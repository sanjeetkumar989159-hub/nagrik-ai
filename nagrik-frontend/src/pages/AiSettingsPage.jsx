import React, { useState, useEffect } from 'react';
import {
  Sliders,
  CheckCircle2,
  AlertCircle,
  Cpu,
  RefreshCw,
  Code
} from 'lucide-react';
import { getAiConfig, saveAiConfig } from '../services/aiService';
import { isGeminiConfigured } from '../services/geminiAiService';

export function AiSettingsPage() {
  const [config, setConfig] = useState(getAiConfig());
  const [apiKey, setApiKey] = useState('');
  const [provider, setProvider] = useState(config.provider || 'local_heuristic');
  const [endpointUrl, setEndpointUrl] = useState(config.endpointUrl || '');
  const [saveSuccess, setSaveSuccess] = useState(false);
  const [testResult, setTestResult] = useState(null);
  const [testing, setTesting] = useState(false);

  useEffect(() => {
    const loaded = getAiConfig();
    setConfig(loaded);
    setProvider(loaded.provider || 'local_heuristic');
    setEndpointUrl(loaded.endpointUrl || '');
  }, []);

  const handleSave = (e) => {
    e.preventDefault();
    const updated = {
      ...config,
      provider,
      apiKey: apiKey.trim(),
      endpointUrl: endpointUrl.trim()
    };
    saveAiConfig(updated);
    setConfig(getAiConfig());
    setSaveSuccess(true);
    setTimeout(() => setSaveSuccess(false), 2500);
  };

  const handleTestConnection = async () => {
    setTesting(true);
    setTestResult(null);

    if (provider === 'local_heuristic') {
      setTesting(false);
      setTestResult({
        success: true,
        message:
          'Local heuristic engine is active. Deterministic bilingual civic classification and urgency scoring operate with zero external network dependencies.'
      });
      return;
    }

    const activeKey = apiKey.trim();
    if (!activeKey && !isGeminiConfigured()) {
      setTesting(false);
      setTestResult({
        success: false,
        message: 'Please provide a valid Gemini API key to verify external endpoint connectivity.'
      });
      return;
    }

    try {
      // Send API key in HTTP header (x-goog-api-key), never in URL query string
      const response = await fetch(endpointUrl, {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          ...(activeKey ? { 'x-goog-api-key': activeKey } : {})
        },
        body: JSON.stringify({
          contents: [{ parts: [{ text: 'Respond strictly with JSON {"status": "ok"}' }] }]
        })
      });

      setTesting(false);
      if (response.ok) {
        setTestResult({
          success: true,
          message: 'Connection successful. External Gemini API responded with HTTP 200 OK.'
        });
      } else {
        const errorData = await response.json().catch(() => ({}));
        setTestResult({
          success: false,
          message: `API Error: ${errorData.error?.message || 'Authentication failed'}`
        });
      }
    } catch (err) {
      setTesting(false);
      setTestResult({
        success: false,
        message: `Network Error: ${err.message}`
      });
    }
  };

  const geminiLive = (provider === 'gemini' && Boolean(apiKey.trim())) || isGeminiConfigured();

  return (
    <div className="max-w-4xl mx-auto px-4 sm:px-6 lg:px-8 py-8 space-y-6">
      {/* Title */}
      <div className="bg-white p-6 rounded-lg border border-slate-200 shadow-sm space-y-1">
        <div className="text-xs font-semibold uppercase tracking-wider text-blue-900 flex items-center gap-1.5">
          <Sliders className="w-4 h-4" aria-hidden="true" />
          <span>System Architecture & Integration</span>
        </div>
        <h1 className="text-2xl font-bold text-slate-900">
          AI & Automated Classification Settings
        </h1>
        <p className="text-xs text-slate-600 max-w-2xl leading-relaxed">
          NAGRIK AI uses a transparent integration framework. When no external AI key is supplied, the platform operates in deterministic rule-based heuristic mode without pretending to make external API calls.
        </p>
      </div>

      {/* Active Mode Banner */}
      <div className="bg-white p-5 rounded-lg border border-slate-200 shadow-sm flex items-start gap-3">
        <div
          className={`w-8 h-8 rounded-full flex items-center justify-center flex-shrink-0 ${
            geminiLive ? 'bg-emerald-100 text-emerald-800' : 'bg-blue-100 text-blue-900'
          }`}
        >
          <Cpu className="w-4 h-4" aria-hidden="true" />
        </div>
        <div className="space-y-1">
          <div className="flex flex-wrap items-center gap-2">
            <span className="text-xs font-bold text-slate-900">
              Active Classification Engine:
            </span>
            <span
              className={`text-[11px] font-mono font-semibold px-2 py-0.5 rounded ${
                geminiLive
                  ? 'bg-emerald-50 text-emerald-800 border border-emerald-200'
                  : 'bg-blue-50 text-blue-900 border border-blue-200'
              }`}
            >
              {geminiLive
                ? 'Google Gemini Live API + Deterministic Rule Fallback'
                : 'Deterministic Civic Rule Engine (Offline-Ready)'}
            </span>
          </div>
          <p className="text-xs text-slate-600 leading-relaxed">
            {geminiLive
              ? 'External LLM integration is configured. Issue titles, descriptions, and photos can be evaluated with Gemini alongside rule-based checks.'
              : 'Local deterministic heuristics are active. Civic issues are categorized across 10 standard civic categories with transparent urgency scoring and zero external network dependencies.'}
          </p>
        </div>
      </div>

      {/* Configuration Form */}
      <form onSubmit={handleSave} className="bg-white p-6 rounded-lg border border-slate-200 shadow-sm space-y-4">
        <h2 className="text-sm font-bold text-slate-900 uppercase tracking-wider border-b border-slate-100 pb-2">
          Engine Configuration
        </h2>

        {saveSuccess && (
          <div
            role="status"
            className="p-3 rounded bg-emerald-50 border border-emerald-200 text-emerald-800 text-xs flex items-center gap-2"
          >
            <CheckCircle2 className="w-4 h-4" aria-hidden="true" />
            <span>Settings saved cleanly to session storage (cleared when browser tab closes).</span>
          </div>
        )}

        <fieldset className="space-y-2">
          <legend className="block text-xs font-semibold text-slate-800 mb-1">
            Classification Engine Mode
          </legend>
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <label
              className={`p-3 rounded border text-xs cursor-pointer flex flex-col gap-1 ${
                provider === 'local_heuristic' ? 'border-blue-900 bg-blue-50/50' : 'border-slate-200 hover:bg-slate-50'
              }`}
            >
              <div className="flex items-center gap-2">
                <input
                  type="radio"
                  name="provider"
                  value="local_heuristic"
                  checked={provider === 'local_heuristic'}
                  onChange={() => setProvider('local_heuristic')}
                  className="text-blue-900"
                />
                <span className="font-bold text-slate-900">Deterministic Rule Engine (Offline)</span>
              </div>
              <span className="text-[11px] text-slate-600 pl-5">
                Zero external dependencies. Boundary-safe bilingual EN/HI keyword matching & transparent urgency scoring.
              </span>
            </label>

            <label
              className={`p-3 rounded border text-xs cursor-pointer flex flex-col gap-1 ${
                provider === 'gemini' ? 'border-blue-900 bg-blue-50/50' : 'border-slate-200 hover:bg-slate-50'
              }`}
            >
              <div className="flex items-center gap-2">
                <input
                  type="radio"
                  name="provider"
                  value="gemini"
                  checked={provider === 'gemini'}
                  onChange={() => setProvider('gemini')}
                  className="text-blue-900"
                />
                <span className="font-bold text-slate-900">Google Gemini LLM Endpoint</span>
              </div>
              <span className="text-[11px] text-slate-600 pl-5">
                Routes optional multimodal triage through Google Gemini API when a valid session or env API key is supplied.
              </span>
            </label>
          </div>
        </fieldset>

        {provider === 'gemini' && (
          <div className="space-y-3 pt-2 border-t border-slate-100">
            <div>
              <label htmlFor="ai-settings-api-key" className="block text-xs font-semibold text-slate-800 mb-1">
                Gemini API Key (Session-Only)
              </label>
              <input
                id="ai-settings-api-key"
                type="password"
                autoComplete="off"
                value={apiKey}
                onChange={(e) => setApiKey(e.target.value)}
                placeholder="Paste runtime Gemini API key (never saved persistently)"
                className="w-full text-xs font-mono rounded border border-slate-300 px-3 py-2 text-slate-900"
              />
              <span className="text-[11px] text-slate-600 block mt-1">
                Stored strictly in volatile browser <code className="font-mono">sessionStorage</code> for this tab session and transmitted via <code className="font-mono">x-goog-api-key</code> header.
              </span>
            </div>

            <div>
              <label htmlFor="ai-settings-endpoint" className="block text-xs font-semibold text-slate-800 mb-1">
                API Endpoint URL
              </label>
              <input
                id="ai-settings-endpoint"
                type="url"
                value={endpointUrl}
                onChange={(e) => setEndpointUrl(e.target.value)}
                className="w-full text-xs font-mono rounded border border-slate-300 px-3 py-2 text-slate-900"
              />
            </div>
          </div>
        )}

        {testResult && (
          <div
            role={testResult.success ? 'status' : 'alert'}
            className={`p-3 rounded text-xs border flex items-start gap-2 ${
              testResult.success
                ? 'bg-emerald-50 border-emerald-200 text-emerald-800'
                : 'bg-red-50 border-red-200 text-red-800'
            }`}
          >
            {testResult.success ? (
              <CheckCircle2 className="w-4 h-4 mt-0.5 flex-shrink-0" aria-hidden="true" />
            ) : (
              <AlertCircle className="w-4 h-4 mt-0.5 flex-shrink-0" aria-hidden="true" />
            )}
            <div>
              <span className="font-semibold block">
                {testResult.success ? 'Engine Verification Passed' : 'Verification Issue'}
              </span>
              <span>{testResult.message}</span>
            </div>
          </div>
        )}

        <div className="flex items-center justify-between pt-3 border-t border-slate-100">
          <button
            type="button"
            onClick={handleTestConnection}
            disabled={testing}
            className="py-2 px-3 rounded border border-slate-300 hover:bg-slate-50 text-slate-700 text-xs font-medium flex items-center gap-1.5"
          >
            <RefreshCw className={`w-3.5 h-3.5 ${testing ? 'animate-spin' : ''}`} aria-hidden="true" />
            <span>{testing ? 'Testing...' : 'Verify Engine Connection'}</span>
          </button>

          <button
            type="submit"
            className="py-2 px-5 rounded bg-blue-900 hover:bg-blue-800 text-white text-xs font-semibold shadow-sm transition-colors"
          >
            Save Configuration
          </button>
        </div>
      </form>

      {/* Code Architecture Documentation Card */}
      <div className="bg-white p-5 rounded-lg border border-slate-200 shadow-sm space-y-2 text-xs">
        <h2 className="font-bold text-slate-900 flex items-center gap-1.5">
          <Code className="w-4 h-4 text-slate-600" aria-hidden="true" />
          <span>Integration Architecture Overview</span>
        </h2>
        <p className="text-slate-600 leading-relaxed text-[11px]">
          <code className="font-mono bg-slate-100 px-1 py-0.5 rounded text-slate-800">src/services/civicAssistantEngine.js</code>{' '}
          powers deterministic bilingual classification & urgency scoring across both{' '}
          <code className="font-mono bg-slate-100 px-1 py-0.5 rounded text-slate-800">CivicAssistantWidget</code> and{' '}
          <code className="font-mono bg-slate-100 px-1 py-0.5 rounded text-slate-800">SubmitComplaintPage</code>, while{' '}
          <code className="font-mono bg-slate-100 px-1 py-0.5 rounded text-slate-800">src/services/geminiAiService.js</code>{' '}
          lazy-loads the Google Gemini SDK only when explicitly configured.
        </p>
      </div>
    </div>
  );
}
