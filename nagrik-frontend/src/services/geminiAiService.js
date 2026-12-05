import { COMPLAINT_CATEGORIES } from './complaintsService';
import { DEFAULT_DEPARTMENTS } from './departmentService';
import { ALLOWED_SEVERITIES, sanitizeText } from '../utils/security';

const RUNTIME_KEY_STORAGE = 'nagrik_gemini_api_key';

function getGeminiApiKey() {
  const envKey = import.meta.env.VITE_GEMINI_API_KEY;
  if (envKey && envKey.trim().length > 0) return envKey.trim();

  try {
    const sessionVal = sessionStorage.getItem(RUNTIME_KEY_STORAGE);
    if (sessionVal && sessionVal.trim().length > 0) return sessionVal.trim();
  } catch {
    // ignore storage access issues
  }

  return null;
}

export function isGeminiConfigured() {
  const key = getGeminiApiKey();
  return Boolean(key && key !== 'your_gemini_api_key' && key.length > 10);
}

/**
 * Stores user-entered Gemini key only in volatile sessionStorage (never persistent localStorage).
 */
export function saveRuntimeGeminiKey(key) {
  try {
    if (key && key.trim()) {
      sessionStorage.setItem(RUNTIME_KEY_STORAGE, key.trim());
    } else {
      sessionStorage.removeItem(RUNTIME_KEY_STORAGE);
    }
    // Remove any legacy persistent key if present
    try {
      localStorage.removeItem(RUNTIME_KEY_STORAGE);
    } catch {
      // ignore
    }
    return true;
  } catch {
    return false;
  }
}

/**
 * Real Gemini API Analysis (lazy-loads @google/generative-ai SDK only when invoked).
 * Validates external LLM response fields against official municipal allowlists.
 */
export async function analyzeComplaintWithGemini(
  title,
  description,
  imageBase64 = null,
  recentComplaints = []
) {
  if (!isGeminiConfigured()) {
    return {
      isAvailable: false,
      status: 'UNCONFIGURED',
      error:
        'Google Gemini API key not configured in .env. Real AI analysis requires a valid API key from Google AI Studio.'
    };
  }

  const apiKey = getGeminiApiKey();
  const modelName = import.meta.env.VITE_GEMINI_MODEL || 'gemini-1.5-flash';

  try {
    const { GoogleGenerativeAI } = await import('@google/generative-ai');
    const genAI = new GoogleGenerativeAI(apiKey);
    const model = genAI.getGenerativeModel({
      model: modelName,
      generationConfig: {
        responseMimeType: 'application/json'
      }
    });

    const categoryList = COMPLAINT_CATEGORIES.map((c) => c.name).join(', ');
    const departmentList = DEFAULT_DEPARTMENTS.map((d) => d.name).join(', ');

    const recentSample = recentComplaints.slice(0, 8).map((c) => ({
      id: c.id,
      title: sanitizeText(c.title, 120),
      category: c.categoryName,
      ward: c.ward
    }));

    const cleanTitle = sanitizeText(title, 160);
    const cleanDescription = sanitizeText(description, 2000);

    const systemPrompt = `You are an expert municipal grievance triage officer.
Analyze this civic issue report submitted by a citizen:
Issue Title: "${cleanTitle}"
Issue Description: "${cleanDescription}"

Allowed Categories: [${categoryList}]
Allowed Departments: [${departmentList}]

Recent Complaints in the same city for duplicate check:
${JSON.stringify(recentSample)}

Evaluate and return valid JSON with the following schema:
{
  "suggestedCategory": "Exact match from Allowed Categories",
  "suggestedSeverity": "Low" | "Medium" | "High" | "Emergency",
  "suggestedDepartment": "Exact match from Allowed Departments",
  "summary": "1 concise sentence summarizing the core physical problem",
  "isPotentialDuplicate": boolean,
  "duplicateComplaintId": "ID if duplicate found, else null",
  "reasoning": "1 sentence explanation citing detected hazard factors"
}`;

    const parts = [{ text: systemPrompt }];

    if (imageBase64 && typeof imageBase64 === 'string' && imageBase64.includes(',')) {
      const mimeType = imageBase64.substring(imageBase64.indexOf(':') + 1, imageBase64.indexOf(';'));
      const base64Data = imageBase64.split(',')[1];
      if (base64Data && /^image\/(jpeg|jpg|png|webp)$/i.test(mimeType)) {
        parts.push({
          inlineData: {
            data: base64Data,
            mimeType
          }
        });
      }
    }

    const result = await model.generateContent(parts);
    const textResponse = result.response.text();
    const parsed = JSON.parse(textResponse);

    const validCategory = COMPLAINT_CATEGORIES.find(
      (c) => c.name.toLowerCase() === String(parsed.suggestedCategory || '').toLowerCase()
    );
    const validDept = DEFAULT_DEPARTMENTS.find(
      (d) => d.name.toLowerCase() === String(parsed.suggestedDepartment || '').toLowerCase()
    );
    const validSeverity = ALLOWED_SEVERITIES.includes(parsed.suggestedSeverity)
      ? parsed.suggestedSeverity
      : 'Medium';

    return {
      isAvailable: true,
      status: 'SUCCESS',
      isAiSuggestion: true,
      modelUsed: modelName,
      generatedAt: new Date().toISOString(),
      suggestedCategory: validCategory ? validCategory.name : 'Other Civic Grievance',
      suggestedSeverity: validSeverity,
      suggestedDepartment: validDept ? validDept.name : 'Public Works Department',
      summary: sanitizeText(parsed.summary || cleanTitle, 240),
      isPotentialDuplicate: Boolean(parsed.isPotentialDuplicate),
      duplicateComplaintId: parsed.duplicateComplaintId
        ? sanitizeText(parsed.duplicateComplaintId, 40)
        : null,
      reasoning: sanitizeText(parsed.reasoning || 'Evaluated using Google Gemini model.', 300)
    };
  } catch (err) {
    console.error('Gemini API call failed:', err);
    return {
      isAvailable: false,
      status: 'API_ERROR',
      error: `Gemini API request failed: ${err.message || 'Unknown network error'}`
    };
  }
}
