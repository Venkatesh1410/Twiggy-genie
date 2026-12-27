import { getUserById } from "./auth";
import { getCart } from "./commerce";
import {
  DISH_NOT_IN_CATALOGUE,
  HIGH_VALUE_LIMIT,
  RESTAURANT_NOT_IN_CATALOGUE,
  cartFitsRequest,
  constraintsFrom,
  hasFreshConstraints,
  isAmbiguousAck,
  isOffTopicQuestion,
  isPlainNo,
  isPlainYes,
  isStatusQuestion,
  isYesBut,
  mergeConstraints,
  normalizeMessage,
  offTopicReply,
  parseRequest,
  profileHandoff,
  shouldAskClarifyingQuestion,
  type ProfilePrompt,
} from "./genie-policy";
import { estimateGroqCostUsd, llmEnabled, runLlmTurn, type LlmUsage } from "./genie-llm";
import {
  answerStatusQuestion,
  catalogueDishFromMessage,
  catalogueMissReply,
  emitTool,
  pendingConfirmationReply,
  previewAndWait,
  runDeterministicPlanner,
} from "./genie-planner";
import { loadGenieSession, saveGenieSession, type GenieSession } from "./genie-session";
import { hinglishReply, looksHinglish, wantsHinglishReply, wantsPreviewConfirm } from "./hinglish";
import { GenieMcpSession } from "./genie-tools";
import {
  basketLine,
  isUsualRequest,
  loadPreferenceMemory,
  wantsLastOrder,
  type PreferenceBasket,
} from "./preferences";
import { isSuggestionRequest, suggestDishes, suggestionReply } from "./suggestions";
import type { UserProfile } from "./types";

export type GenieEvent = Record<string, unknown>;

export type GenieTurnResult = {
  text: string;
  events: GenieEvent[];
  toolCalls: number;
  confirmation_id: string | null;
  placed: boolean;
  model: string;
  usage: LlmUsage;
  cost_usd: number;
  fallback: boolean;
  profile_prompt: ProfilePrompt | null;
};

function emptyUsage(): LlmUsage {
  return { prompt_tokens: 0, completion_tokens: 0, total_tokens: 0 };
}

async function placeStoredOrder(
  mcp: GenieMcpSession,
  emit: (event: GenieEvent) => void,
  confirmationId: string,
): Promise<string> {
  const placed = await emitTool(mcp, emit, "place_order", { confirmation_id: confirmationId }, { allowPlaceOrder: true });
  if (placed.isError) {
    return `I could not place the order: ${placed.text}`;
  }
  const order = placed.data.order as
    | { id?: string; total?: number; eta_minutes?: number; map_proof?: unknown }
    | undefined;
  return `Order ${order?.id ?? ""} is placed. Total ₹${order?.total ?? "?"}, scored ETA ${order?.eta_minutes ?? "?"} min.`.trim();
}

export async function runGenieTurn(input: {
  user: UserProfile;
  message: string;
  emit?: (event: GenieEvent) => void;
}): Promise<GenieTurnResult> {
  const events: GenieEvent[] = [];
  const emit = (event: GenieEvent) => {
    events.push(event);
    input.emit?.(event);
  };

  const session = await loadGenieSession(input.user.id);
  const user = (await getUserById(input.user.id)) ?? input.user;
  const mcp = new GenieMcpSession(user);
  let toolCalls = 0;
  const countingEmit = (event: GenieEvent) => {
    if (event.type === "tool_call") toolCalls += 1;
    emit(event);
  };

  let text = "";
  let model = "deterministic-planner";
  let usage = emptyUsage();
  let fallback = !llmEnabled();
  let placed = false;
  let profilePrompt: ProfilePrompt | null = null;

  try {
    await mcp.open();
    const cartResult = await mcp.call("view_cart", {});
    const cart = cartResult.cart ?? (await getCart(user));
    const openingParsed = await parseTurn(input.message, user);
    const openingHandoff = profileHandoff(openingParsed, user);
    const catalogueMiss =
      !isPlainYes(input.message) &&
      !isPlainNo(input.message) &&
      !isStatusQuestion(input.message) &&
      !openingHandoff &&
      !isOffTopicQuestion(input.message, openingParsed) &&
      !isAmbiguousAck(input.message) &&
      !wantsPreviewConfirm(input.message)
        ? await catalogueMissForTurn(mcp, countingEmit, input.message, user)
        : null;

    if (session.awaiting === "yes" && isPlainYes(input.message) && session.confirmation_id) {
      text = await placeStoredOrder(mcp, countingEmit, session.confirmation_id);
      placed = /is placed/.test(text);
      session.confirmation_id = null;
      session.preview = null;
      session.awaiting = null;
      session.high_value_asked = false;
    } else if (session.awaiting === "high_value" && isPlainYes(input.message)) {
      const previewed = await previewAndWait(mcp, countingEmit, true);
      text = previewed.text;
      session.preview = previewed.preview;
      session.confirmation_id = (previewed.preview.confirmation_id as string | null) ?? null;
      session.awaiting = previewed.awaiting;
      session.high_value_asked = true;
    } else if (isStatusQuestion(input.message)) {
      const answered = await answerStatusQuestion({ mcp, emit: countingEmit, cart, user });
      text = answered.text;
      // Status questions must not search, replace the cart, or drop a pending yes.
    } else if (wantsPreviewConfirm(input.message)) {
      const viewed = await emitTool(mcp, countingEmit, "view_cart", {});
      const live = viewed.cart ?? cart;
      if (!live.items.length) {
        text = "The cart is empty. What should I order?";
        session.preview = null;
        session.confirmation_id = null;
        session.awaiting = null;
      } else {
        const previewed = await previewAndWait(mcp, countingEmit, session.high_value_asked);
        text = previewed.text;
        session.preview = previewed.preview;
        session.confirmation_id = (previewed.preview.confirmation_id as string | null) ?? null;
        session.awaiting = previewed.awaiting;
        if (previewed.awaiting === "high_value") session.high_value_asked = true;
      }
      // Preview and wait. Do not place until a plain yes or haan.
    } else if (openingHandoff) {
      text = openingHandoff.reply;
      profilePrompt = openingHandoff.prompt;
      // Chat never rewrites the saved profile. Leave the cart as it is.
    } else if (isOffTopicQuestion(input.message, openingParsed)) {
      text = offTopicReply();
    } else if (
      session.awaiting &&
      (isAmbiguousAck(input.message) || isSuggestionRequest(normalizeMessage(input.message)))
    ) {
      const viewed = await emitTool(mcp, countingEmit, "view_cart", {});
      const live = viewed.cart ?? cart;
      text = pendingConfirmationReply(live, user, session.preview, session.awaiting);
      // okay and a hungry aside are not a new order and are not a plain yes.
    } else if (catalogueMiss) {
      text = catalogueMiss;
      // Missing catalogue dishes or restaurants do not change the cart.
    } else if (isUsualRequest(normalizeMessage(input.message))) {
      const filled = await fillRememberedBasket({
        user,
        message: input.message,
        mcp,
        emit: countingEmit,
      });
      text = filled.text;
      session.preview = filled.preview;
      session.confirmation_id = filled.confirmation_id;
      session.awaiting = filled.awaiting;
      if (!filled.awaiting) {
        const live = await getCart(user);
        if (live.items.length > 0) {
          const previewed = await previewAndWait(mcp, countingEmit, false);
          session.preview = previewed.preview;
          session.confirmation_id = (previewed.preview.confirmation_id as string | null) ?? null;
          session.awaiting = previewed.awaiting;
          text = `${filled.text} ${pendingConfirmationReply(live, user, session.preview, session.awaiting)}`;
        }
      }
    } else if (!session.awaiting && isSuggestionRequest(normalizeMessage(input.message))) {
      const suggestions = await suggestDishes(user);
      text = suggestionReply(suggestions);
    } else if (isYesBut(input.message) || (session.awaiting && !isPlainYes(input.message))) {
      const parsed = mergeConstraints(await parseTurn(input.message, user), session.constraints);
      if (parsed.wantsBetter || parsed.wantsSummary || parsed.wantsBest) {
        const planned = await runDeterministicPlanner({
          user,
          message: input.message,
          mcp,
          emit: countingEmit,
          cart,
          parsed,
        });
        text = planned.text;
        if (planned.preview || planned.confirmation_id || planned.awaiting) {
          session.preview = planned.preview;
          session.confirmation_id = planned.confirmation_id;
          session.awaiting = planned.awaiting;
        }
      } else if (parsed.makeItTwo || /\btwo\b/i.test(input.message)) {
        const planned = await runDeterministicPlanner({
          user,
          message: "make it two",
          mcp,
          emit: countingEmit,
          cart,
        });
        text = planned.text;
        session.preview = planned.preview;
        session.confirmation_id = planned.confirmation_id;
        session.awaiting = planned.awaiting;
      } else if (llmEnabled() && !looksHinglish(input.message)) {
        const llm = await runSafeLlm(user, session, input.message, mcp, countingEmit, true);
        text = llm.text;
        model = llm.model;
        usage = llm.usage;
        fallback = llm.fallback;
        if (!(llm.fallback && session.confirmation_id)) {
          await syncPreviewFromTools(user, mcp, session, countingEmit);
        }
      } else {
        const planned = await runDeterministicPlanner({
          user,
          message: input.message,
          mcp,
          emit: countingEmit,
          cart,
        });
        text = planned.text;
        session.preview = planned.preview;
        session.confirmation_id = planned.confirmation_id;
        session.awaiting = planned.awaiting;
      }
    } else {
      const parsed = mergeConstraints(await parseTurn(input.message, user), session.constraints);
      const followUp = parsed.wantsBetter || parsed.wantsSummary || parsed.wantsBest;
      const ask = followUp
        ? ({ ask: false } as const)
        : shouldAskClarifyingQuestion(parsed, user, cart.item_count);
      if (followUp) {
        const planned = await runDeterministicPlanner({
          user,
          message: input.message,
          mcp,
          emit: countingEmit,
          cart,
          parsed,
        });
        text = planned.text;
        if (planned.preview || planned.confirmation_id || planned.awaiting) {
          session.preview = planned.preview;
          session.confirmation_id = planned.confirmation_id;
          session.awaiting = planned.awaiting;
        }
      } else if (ask.ask) {
        const remembered = await usualOfferForVagueRequest(user, input.message);
        text = remembered ?? ask.question;
        session.awaiting = null;
        session.confirmation_id = null;
        session.preview = null;
      } else if (llmEnabled() && !looksHinglish(input.message)) {
        for (const item of cart.items) {
          await mcp.call("remove_from_cart", { dish_id: item.dish_id });
        }
        const llm = await runSafeLlm(user, session, input.message, mcp, countingEmit, true);
        text = llm.text;
        model = llm.model;
        usage = llm.usage;
        fallback = llm.fallback;
        const parsedNow = mergeConstraints(await parseTurn(input.message, user), session.constraints);
        let liveCart = await getCart(user);
        if (!llm.fallback && !cartFitsRequest(liveCart, parsedNow, user)) {
          for (const item of liveCart.items) {
            await mcp.call("remove_from_cart", { dish_id: item.dish_id });
          }
          const planned = await runDeterministicPlanner({
            user,
            message: input.message,
            mcp,
            emit: countingEmit,
            cart: await getCart(user),
            parsed: parsedNow,
          });
          text = planned.text;
          model = "deterministic-planner";
          fallback = true;
          session.preview = planned.preview;
          session.confirmation_id = planned.confirmation_id;
          session.awaiting = planned.awaiting;
          liveCart = await getCart(user);
        }
        if (liveCart.items.length > 0) {
          if (!(fallback && session.confirmation_id)) {
            await syncPreviewFromTools(user, mcp, session, countingEmit);
          }
          if (session.preview && Number(session.preview.total ?? 0) > HIGH_VALUE_LIMIT && !session.confirmation_id) {
            session.awaiting = "high_value";
            if (!text.includes(String(session.preview.total))) {
              text = `${text} The cart total is ₹${session.preview.total}, which is above ₹2000. Reply yes if you want me to keep this total?`;
            }
          } else if (session.confirmation_id) {
            session.awaiting = "yes";
            if (!/\byes\b/i.test(text)) {
              text = `${text} Reply yes to place the order.`;
            }
          }
        }
      } else {
        const planned = await runDeterministicPlanner({
          user,
          message: input.message,
          mcp,
          emit: countingEmit,
          cart,
        });
        text = planned.text;
        session.preview = planned.preview;
        session.confirmation_id = planned.confirmation_id;
        session.awaiting = planned.awaiting;
        if (planned.awaiting === "high_value") session.high_value_asked = true;
      }
    }

    const rawParsed = await parseTurn(input.message, user);
    const latest = mergeConstraints(rawParsed, session.constraints);
    const conflicted = Boolean(profileHandoff(rawParsed, user));
    if (
      rawParsed.wantsStatus ||
      isStatusQuestion(input.message) ||
      conflicted ||
      isOffTopicQuestion(input.message, rawParsed) ||
      isAmbiguousAck(input.message) ||
      Boolean(catalogueMiss) ||
      isUsualRequest(normalizeMessage(input.message)) ||
      isSuggestionRequest(normalizeMessage(input.message))
    ) {
      // Keep the saved spicy, diet, allergen, budget, and ETA limits.
    } else if (!rawParsed.wantsBetter && !rawParsed.wantsSummary && !rawParsed.wantsBest) {
      if (hasFreshConstraints(rawParsed) || !session.constraints) {
        session.constraints = constraintsFrom(rawParsed, user);
      }
    } else if (session.constraints) {
      session.constraints = {
        ...session.constraints,
        maxPrice: latest.maxPrice,
        maxEta: latest.maxEta,
        spiceMin: latest.spiceMin,
        spiceMax: latest.spiceMax,
      };
    }
    text = (profilePrompt ? text : shortenReply(text)).replace(/\s*The planner is answering\.?/gi, "").trim();
    if (wantsHinglishReply(input.message)) {
      text = hinglishReply(text);
    }
    session.messages.push({ role: "user", content: input.message });
    session.messages.push({ role: "assistant", content: text });
    session.last_question = text.includes("?") ? text : session.last_question;
    await saveGenieSession(session);

    for (const chunk of chunkText(text)) {
      emit({ type: "text", text: chunk });
    }
    emit({
      type: "done",
      text,
      confirmation_id: session.confirmation_id,
      awaiting: session.awaiting,
      model,
      fallback,
      cost_usd: usage.total_tokens ? estimateGroqCostUsd(usage) : 0,
      profile_prompt: profilePrompt,
    });

    return {
      text,
      events,
      toolCalls,
      confirmation_id: session.confirmation_id,
      placed,
      model,
      usage,
      cost_usd: usage.total_tokens ? estimateGroqCostUsd(usage) : 0,
      fallback,
      profile_prompt: profilePrompt,
    };
  } finally {
    await mcp.close();
  }
}

async function parseTurn(message: string, user: UserProfile) {
  const parsed = parseRequest(message, user);
  if (!parsed.dish && !parsed.restaurantQuery && !parsed.wantsStatus) {
    parsed.dish = await catalogueDishFromMessage(parsed.normalized);
  }
  return parsed;
}

async function usualOfferForVagueRequest(user: UserProfile, message: string): Promise<string | null> {
  const parsed = parseRequest(message, user);
  const vague =
    parsed.vagueNice ||
    /^something nice\b/i.test(parsed.normalized) ||
    /^(hi|hello|hey|namaste)\b/i.test(parsed.normalized);
  if (!vague) return null;
  const memory = await loadPreferenceMemory(user);
  if (!memory.usual) return null;
  if (!memory.usual.orderable) {
    return `Your usual from ${memory.usual.restaurant_name} cannot be ordered now. ${memory.usual.blocked_reason} Which dish should I look for?`;
  }
  return `Your usual from ${memory.usual.restaurant_name} is ${basketLine(memory.usual)}, ₹${memory.usual.total}. Say my usual if you want that, or tell me a different dish?`;
}

async function fillRememberedBasket(input: {
  user: UserProfile;
  message: string;
  mcp: GenieMcpSession;
  emit: (event: GenieEvent) => void;
}): Promise<{
  text: string;
  preview: Record<string, unknown> | null;
  confirmation_id: string | null;
  awaiting: "yes" | "high_value" | null;
}> {
  const memory = await loadPreferenceMemory(input.user);
  const basket: PreferenceBasket | null = wantsLastOrder(input.message)
    ? memory.last_order
    : (memory.usual ?? memory.last_order);
  if (!basket) {
    return {
      text: "I do not have a usual order yet. Which dish should I look for?",
      preview: null,
      confirmation_id: null,
      awaiting: null,
    };
  }
  if (!basket.orderable) {
    return {
      text: `I cannot repeat ${basketLine(basket)} from ${basket.restaurant_name}. ${basket.blocked_reason} Which dish should I look for?`,
      preview: null,
      confirmation_id: null,
      awaiting: null,
    };
  }

  const live = await emitTool(input.mcp, input.emit, "view_cart", {});
  for (const item of live.cart?.items ?? []) {
    await emitTool(input.mcp, input.emit, "remove_from_cart", { dish_id: item.dish_id });
  }
  for (const item of basket.items) {
    const added = await emitTool(input.mcp, input.emit, "add_to_cart", {
      dish_id: item.dish_id,
      quantity: item.quantity,
    });
    if (added.isError) {
      return {
        text: `I could not repeat ${item.name}: ${added.text}`,
        preview: null,
        confirmation_id: null,
        awaiting: null,
      };
    }
  }
  const previewed = await previewAndWait(input.mcp, input.emit, false);
  const label = wantsLastOrder(input.message) ? "Last order" : "Your usual";
  return {
    text:
      previewed.awaiting === "high_value"
        ? `${label} from ${basket.restaurant_name} is ${basketLine(basket)}. ${previewed.text}`
        : `${label} from ${basket.restaurant_name} is ${basketLine(basket)}, ₹${basket.total}. Reply yes to place.`,
    preview: previewed.preview,
    confirmation_id: (previewed.preview.confirmation_id as string | null) ?? null,
    awaiting: previewed.awaiting,
  };
}

async function catalogueMissForTurn(
  mcp: GenieMcpSession,
  emit: (event: GenieEvent) => void,
  message: string,
  user: UserProfile,
): Promise<string | null> {
  const parsed = await parseTurn(message, user);
  if (!parsed.dish && !parsed.restaurantQuery) return null;
  if (parsed.wantsBetter || parsed.wantsSummary || parsed.wantsBest || parsed.wantsStatus) return null;
  return catalogueMissReply({ mcp, emit, parsed, user });
}

function isExactCatalogueRefusal(text: string): boolean {
  return text === DISH_NOT_IN_CATALOGUE || text === RESTAURANT_NOT_IN_CATALOGUE;
}

async function runSafeLlm(
  user: UserProfile,
  session: GenieSession,
  message: string,
  mcp: GenieMcpSession,
  emit: (event: GenieEvent) => void,
  allowCartTools: boolean,
): Promise<{ text: string; model: string; usage: LlmUsage; fallback: boolean }> {
  try {
    const llm = await runLlmTurn({
      user,
      history: session.messages,
      message,
      mcp,
      emit,
      allowCartTools,
    });
    return { text: llm.text, model: llm.model, usage: llm.usage, fallback: false };
  } catch (error) {
    console.error("Groq turn failed; using planner.", error instanceof Error ? error.message : "unknown");
    const cart = await getCart(user);
    const planned = await runDeterministicPlanner({
      user,
      message,
      mcp,
      emit,
      cart,
    });
    session.preview = planned.preview;
    session.confirmation_id = planned.confirmation_id;
    session.awaiting = planned.awaiting;
    return {
      text: planned.text,
      model: "deterministic-planner",
      usage: emptyUsage(),
      fallback: true,
    };
  }
}

async function syncPreviewFromTools(
  user: UserProfile,
  mcp: GenieMcpSession,
  session: GenieSession,
  emit: (event: GenieEvent) => void,
): Promise<void> {
  const cart = await getCart(user);
  if (!cart.items.length) {
    session.preview = null;
    session.confirmation_id = null;
    session.awaiting = null;
    return;
  }
  const previewed = await previewAndWait(mcp, emit, false);
  session.preview = previewed.preview;
  session.confirmation_id = (previewed.preview.confirmation_id as string | null) ?? null;
  session.awaiting = previewed.awaiting;
}

function shortenReply(text: string): string {
  const cleaned = text
    .replace(/\s*Kitchen \d+ min\.\s*/g, " ")
    .replace(/\s*Road [\d.]+ km, \d+ min from OpenRouteService on OpenStreetMap roads, not live traffic\.\s*/g, " ")
    .replace(/\s*Road lookup was unavailable\.\s*/g, " ")
    .replace(/\s*Expected delivery(?: uses scored ETA)? \d+ min\.\s*/g, " ")
    .replace(/\s+/g, " ")
    .trim();
  if (isExactCatalogueRefusal(cleaned)) return cleaned;
  const sentences = cleaned.split(/(?<=[.!?])\s+/).filter(Boolean);
  if (sentences.length <= 2) return cleaned;
  if (cleaned.includes("?")) return cleaned;
  if (cleaned.includes(DISH_NOT_IN_CATALOGUE) || cleaned.includes(RESTAURANT_NOT_IN_CATALOGUE)) {
    return cleaned;
  }
  const kept = sentences.slice(0, 2).join(" ");
  if (/Reply yes to place/i.test(cleaned) && !/Reply yes to place/i.test(kept)) {
    return `${kept} Reply yes to place.`;
  }
  return kept;
}

function chunkText(text: string): string[] {
  if (!text) return [];
  const parts: string[] = [];
  const size = 48;
  for (let i = 0; i < text.length; i += size) {
    parts.push(text.slice(i, i + size));
  }
  return parts;
}
