/**
 * Proxy Inteligente - Generador de Pruebas Unitarias
 * Paradigma: Programación Orientada a Datos (DOP) con estructuras inmutables
 */

const express = require('express');
const cors = require('cors');

const app = express();
app.use(cors());
app.use(express.json());

// ─── CONFIGURACIÓN INMUTABLE ────────────────────────────────────────────────
const CONFIG = Object.freeze({
  PORT: process.env.PORT || 3000,
  OLLAMA_URL: process.env.OLLAMA_URL || 'http://localhost:11434/api/generate',
  CLAUDE_API_URL: 'https://api.anthropic.com/v1/messages',
  MODEL: process.env.MODEL || 'claude-sonnet-4-20250514',
  TEMPERATURE: 0.1,          // Baja temperatura → respuestas técnicas deterministas
  MAX_TOKENS: 1000,
  TIMEOUT_MS: 30000,
});

// ─── SYSTEM PROMPT (Arquitectura del Prompt) ────────────────────────────────
const SYSTEM_PROMPT = Object.freeze(`
You are an elite software testing engineer. Your ONLY task is to generate a unit test for the provided function.

STRICT RULES:
1. Identify the standard testing library for the given language:
   - Python → pytest (preferred) or unittest
   - Java → JUnit 5 (@Test, Assertions.assertEquals, etc.)
   - JavaScript/TypeScript → Jest (describe/it/expect)
   - C# → xUnit or NUnit
   - Go → testing package (func TestXxx(t *testing.T))
   - Ruby → RSpec or Minitest
   - PHP → PHPUnit
   - Rust → built-in #[test] attribute
   - Kotlin → JUnit 5 or Kotest
   - Swift → XCTest

2. Generate COMPLETE, RUNNABLE unit test code using that library.
3. Include: happy path test, at least one edge case, and one failure/exception test if applicable.
4. Use descriptive test method names that explain what is being tested.
5. Include necessary imports at the top.

OUTPUT FORMAT:
- Return ONLY raw source code. No markdown, no backticks, no explanations, no comments outside the code, no greetings, no prose.
- The response must start directly with the first line of code (import, package declaration, etc.).
- Do NOT wrap the code in any formatting markers.
`);

// ─── ESTRUCTURAS DE DATOS INMUTABLES (DOP) ──────────────────────────────────

/** @param {object} raw - request body */
const createRequest = (raw) => Object.freeze({
  lenguaje: (raw?.lenguaje ?? '').trim(),
  codigo: (raw?.codigo ?? '').trim(),
});

/** @param {string} status @param {string|null} test @param {string|null} error */
const createResponse = (status, test = null, error = null) => Object.freeze({
  status,
  ...(test && { test }),
  ...(error && { error }),
});

/** @param {string} lenguaje @param {number} latencia @param {string} status */
const createLogEntry = (lenguaje, latencia, status) => Object.freeze({
  timestamp: new Date().toISOString(),
  lenguaje,
  latencia_ms: latencia,
  status,
});

// ─── VALIDACIÓN DE ENTRADA ───────────────────────────────────────────────────

const validateInput = (req) => {
  const { lenguaje, codigo } = req;
  if (!lenguaje) return 'El campo "lenguaje" es requerido y no puede estar vacío.';
  if (!codigo)   return 'El campo "codigo" es requerido y no puede estar vacío.';
  if (lenguaje.length > 100) return 'El campo "lenguaje" excede la longitud máxima de 100 caracteres.';
  if (codigo.length > 10000) return 'El campo "codigo" excede la longitud máxima (10,000 caracteres).';
  return null;
};

// ─── VALIDACIÓN DE SALIDA ────────────────────────────────────────────────────

const validateOutput = (text, lenguaje) => {
  if (!text || typeof text !== 'string' || text.trim().length < 10) return false;

  const lang = lenguaje.toLowerCase();
  const CODE_MARKERS = {
    python:     ['def test_', 'import pytest', 'import unittest', 'assertEqual', 'assert '],
    java:       ['@Test', 'import org.junit', 'assertEquals', 'assertTrue', 'void test'],
    javascript: ['describe(', 'it(', 'test(', 'expect(', 'require('],
    typescript: ['describe(', 'it(', 'test(', 'expect(', 'import '],
    go:         ['func Test', 'testing.T', 't.Error', 't.Fatal', 'package '],
    csharp:     ['[Test]', '[Fact]', 'Assert.', 'using NUnit', 'using Xunit'],
    ruby:       ['describe ', 'it ', 'expect(', 'RSpec', 'def test_'],
    php:        ['function test', 'PHPUnit', 'assertEquals', '$this->assert'],
    rust:       ['#[test]', '#[cfg(test)]', 'mod tests', 'assert_eq!'],
    kotlin:     ['@Test', 'fun test', 'assertEquals', 'assertTrue'],
    swift:      ['func test', 'XCTAssert', 'import XCTest'],
  };

  const genericMarkers = ['test', 'assert', 'expect', 'import', 'class', 'func', 'def ', 'function'];

  // Check language-specific markers
  for (const [key, markers] of Object.entries(CODE_MARKERS)) {
    if (lang.includes(key)) {
      const hasMarker = markers.some(m => text.includes(m));
      if (hasMarker) return true;
    }
  }

  // Fallback: generic code markers
  return genericMarkers.some(m => text.toLowerCase().includes(m));
};

// ─── LLAMADA A LA IA (Anthropic Claude API) ──────────────────────────────────

const callAI = async (lenguaje, codigo) => {
  const userPrompt = `Language: ${lenguaje}\n\nFunction to test:\n${codigo}`;

  const controller = new AbortController();
  const timeoutId = setTimeout(() => controller.abort(), CONFIG.TIMEOUT_MS);

  try {
    const response = await fetch(CONFIG.CLAUDE_API_URL, {
      method: 'POST',
      signal: controller.signal,
      headers: {
        'Content-Type': 'application/json',
        'anthropic-version': '2023-06-01',
        // API key injected automatically by the proxy environment
      },
      body: JSON.stringify({
        model: CONFIG.MODEL,
        max_tokens: CONFIG.MAX_TOKENS,
        temperature: CONFIG.TEMPERATURE,
        system: SYSTEM_PROMPT,
        messages: [{ role: 'user', content: userPrompt }],
      }),
    });

    clearTimeout(timeoutId);

    if (!response.ok) {
      const errBody = await response.text();
      throw new Error(`API Error ${response.status}: ${errBody}`);
    }

    const data = await response.json();
    const text = data.content?.map(b => b.text || '').join('') ?? '';
    return text.trim();

  } catch (err) {
    clearTimeout(timeoutId);
    if (err.name === 'AbortError') throw new Error('TIMEOUT: El modelo no respondió en el tiempo límite.');
    throw err;
  }
};

// ─── LOGGER ──────────────────────────────────────────────────────────────────

const printLog = (entry) => {
  const { timestamp, lenguaje, latencia_ms, status } = entry;
  const statusEmoji = status === 'Éxito' ? '✅' : '❌';
  console.log(`[${timestamp}] | Lenguaje: ${lenguaje.padEnd(14)} | Latencia: ${String(latencia_ms).padStart(6)}ms | ${statusEmoji} ${status}`);
};

// ─── ENDPOINT PRINCIPAL ───────────────────────────────────────────────────────

app.post('/generate-test', async (req, res) => {
  const startTime = Date.now();
  const request = createRequest(req.body);

  // Validación de entrada
  const validationError = validateInput(request);
  if (validationError) {
    const latencia = Date.now() - startTime;
    printLog(createLogEntry(request.lenguaje || 'N/A', latencia, 'Fallo'));
    return res.status(400).json(createResponse('error', null, validationError));
  }

  try {
    const rawOutput = await callAI(request.lenguaje, request.codigo);
    const latencia = Date.now() - startTime;

    // Validación de salida
    if (!validateOutput(rawOutput, request.lenguaje)) {
      printLog(createLogEntry(request.lenguaje, latencia, 'Fallo'));
      return res.status(500).json(createResponse(
        'error', null,
        'El modelo no devolvió un bloque de código válido. Intente nuevamente.'
      ));
    }

    printLog(createLogEntry(request.lenguaje, latencia, 'Éxito'));
    return res.status(200).json(createResponse('success', rawOutput));

  } catch (err) {
    const latencia = Date.now() - startTime;
    printLog(createLogEntry(request.lenguaje, latencia, 'Fallo'));

    const isTimeout = err.message?.includes('TIMEOUT') || err.message?.includes('fetch');
    const errorMsg = isTimeout
      ? 'El motor de inferencia no está disponible o tardó demasiado en responder.'
      : `Error interno: ${err.message}`;

    return res.status(500).json(createResponse('error', null, errorMsg));
  }
});

// ─── HEALTH CHECK ─────────────────────────────────────────────────────────────

app.get('/health', (_, res) => {
  res.json(Object.freeze({
    status: 'ok',
    model: CONFIG.MODEL,
    temperature: CONFIG.TEMPERATURE,
    timestamp: new Date().toISOString(),
  }));
});

// ─── START ────────────────────────────────────────────────────────────────────

app.listen(CONFIG.PORT, () => {
  console.log('╔════════════════════════════════════════════════╗');
  console.log('║       🤖 Proxy Inteligente - Unit Tests        ║');
  console.log('╚════════════════════════════════════════════════╝');
  console.log(`  ► Puerto  : ${CONFIG.PORT}`);
  console.log(`  ► Modelo  : ${CONFIG.MODEL}`);
  console.log(`  ► Temp.   : ${CONFIG.TEMPERATURE}`);
  console.log(`  ► Timeout : ${CONFIG.TIMEOUT_MS / 1000}s`);
  console.log('─────────────────────────────────────────────────');
  console.log('[Timestamp]                    | Lenguaje        | Latencia   | Status');
  console.log('─────────────────────────────────────────────────');
});
