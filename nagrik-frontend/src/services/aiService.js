/**
 * NAGRIK AI - Unified Civic Issue Triage & Configuration Service
 *
 * Bridges AiSettingsPage and triage callers with the canonical
 * civicAssistantEngine (offline-ready deterministic heuristics) and
 * geminiAiService (optional live Google Gemini API integration).
 */

import { COMPLAINT_CATEGORIES } from './complaintsService';
import { analyzeCivicIssue } from './aiClassifier';
import {
  analyzeComplaintWithGemini,
  isGeminiConfigured,
  saveRuntimeGeminiKey
} from './geminiAiService';

const AI_CONFIG_KEY = 'nagrik_ai_integration_config_v3';

export const CIVIC_CATEGORIES = COMPLAINT_CATEGORIES;

export function getAiConfig() {
  let stored = {};
  try {
    const raw = sessionStorage.getItem(AI_CONFIG_KEY);
    if (raw) stored = JSON.parse(raw);
  } catch {
    stored = {};
  }

  return {
    provider: stored.provider || (isGeminiConfigured() ? 'gemini' : 'local_heuristic'),
    endpointUrl:
      stored.endpointUrl ||
      'https://generativelanguage.googleapis.com/v1beta/models/gemini-1.5-flash:generateContent',
    autoSuggestEnabled: stored.autoSuggestEnabled !== false,
    hasRuntimeKey: isGeminiConfigured()
  };
}

export function saveAiConfig(config) {
  try {
    if (config.apiKey !== undefined) {
      saveRuntimeGeminiKey(config.apiKey);
    }
    const nonSecret = {
      provider: config.provider || 'local_heuristic',
      endpointUrl:
        config.endpointUrl ||
        'https://generativelanguage.googleapis.com/v1beta/models/gemini-1.5-flash:generateContent',
      autoSuggestEnabled: config.autoSuggestEnabled !== false
    };
    sessionStorage.setItem(AI_CONFIG_KEY, JSON.stringify(nonSecret));
    return { success: true };
  } catch (e) {
    return { success: false, error: e.message };
  }
}

/**
 * Analyzes grievance text using Gemini when configured & enabled, otherwise falls back
 * transparently to the deterministic rule-based civic assistant engine.
 */
export async function triageCivicIssue(title = '', description = '') {
  const config = getAiConfig();
  const text = `${title} ${description}`.trim();

  if (text.length < 5) {
    return {
      suggestedCategory: 'other',
      suggestedPriority: 'Medium',
      suggestedDepartment: 'Public Works Department',
      confidence: 0,
      source: 'local_heuristic',
      isLiveApi: false,
      statusLabel: 'Local Heuristic Mode (Waiting for input)',
      matchedKeywords: [],
      reasoning: 'Enter issue details to view automated category suggestions.'
    };
  }

  if (config.provider === 'gemini' && isGeminiConfigured()) {
    const geminiRes = await analyzeComplaintWithGemini(title, description);
    if (geminiRes.isAvailable) {
      const catObj = COMPLAINT_CATEGORIES.find(
        (c) => c.name.toLowerCase() === geminiRes.suggestedCategory.toLowerCase()
      );
      return {
        suggestedCategory: catObj ? catObj.id : 'other',
        suggestedPriority: geminiRes.suggestedSeverity,
        suggestedDepartment: geminiRes.suggestedDepartment,
        source: 'gemini_api',
        isLiveApi: true,
        statusLabel: 'Google Gemini Live API',
        matchedKeywords: [],
        reasoning: geminiRes.reasoning
      };
    }
  }

  const localRes = analyzeCivicIssue(title, description);
  return {
    suggestedCategory: localRes.category,
    suggestedPriority: localRes.priority,
    suggestedDepartment: localRes.department,
    confidence: localRes.confidence,
    urgencyScore: localRes.urgencyScore,
    source: 'local_heuristic',
    isLiveApi: false,
    statusLabel: 'Deterministic Civic Rule Engine (Offline-Ready)',
    matchedKeywords: localRes.matchedKeywords || [],
    reasoning: localRes.reasoning
  };
}
