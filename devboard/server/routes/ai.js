const express = require('express');
const { GoogleGenAI } = require('@google/genai');
const { protect } = require('../middleware/auth');

const router = express.Router();
const ai = new GoogleGenAI({ apiKey: process.env.GEMINI_API_KEY });

const stripMarkdownCodeFences = (value) =>
  value
    .trim()
    .replace(/^```(?:json)?\s*/i, '')
    .replace(/\s*```$/, '')
    .trim();

const normalizeComplexity = (value) => {
  const parsed = JSON.parse(stripMarkdownCodeFences(value));
  const numericScore = Number(parsed.score);

  if (!Number.isFinite(numericScore)) {
    throw new Error('Claude returned an invalid complexity score');
  }

  return {
    score: Math.min(10, Math.max(1, Math.round(numericScore))),
    reason:
      typeof parsed.reason === 'string' && parsed.reason.trim()
        ? parsed.reason.trim().replace(/\s+/g, ' ').slice(0, 240)
        : 'No reason provided.',
  };
};

router.post('/complexity', protect, async (req, res) => {
  const { title, description = '' } = req.body || {};

  if (
    typeof title !== 'string' ||
    !title.trim() ||
    title.length > 100 ||
    typeof description !== 'string' ||
    description.length > 500
  ) {
    return res.status(400).json({
      error: 'A task title and an optional description within the allowed length are required.',
    });
  }

  const prompt = `Rate the complexity of this development task from 1 to 10. Reply only with JSON in this exact shape: {"score": 7, "reason": "one concise line"}.\n\nTitle: ${title.trim()}\nDescription: ${description.trim() || 'None provided'}`;

  if (!process.env.ANTHROPIC_API_KEY) {
    if (!process.env.GEMINI_API_KEY) {
      console.error('Complexity analysis is unavailable: neither ANTHROPIC_API_KEY nor GEMINI_API_KEY is configured.');
      return res.status(503).json({ error: 'Complexity analysis is not configured.' });
    }

    try {
      const response = await ai.models.generateContent({
        model: 'gemini-2.5-flash',
        contents: prompt,
      });
      const text = response.text;
      if (typeof text !== 'string') {
        throw new Error('Gemini returned no text content');
      }
      return res.status(200).json(normalizeComplexity(text));
    } catch (error) {
      console.error('Error analyzing task complexity with Gemini:', error.message);
      const isInvalidKey = /API_KEY_INVALID|API key not valid/i.test(error.message || '');
      return res.status(isInvalidKey ? 503 : 502).json({
        error: isInvalidKey
          ? 'Gemini API key is invalid. Update GEMINI_API_KEY in server/.env.'
          : 'Complexity analysis is temporarily unavailable.',
      });
    }
  }

  try {
    const response = await fetch('https://api.anthropic.com/v1/messages', {
      method: 'POST',
      headers: {
        'x-api-key': process.env.ANTHROPIC_API_KEY,
        'anthropic-version': '2026-10-21',
        'content-type': 'application/json',
      },
      body: JSON.stringify({
        model: 'claude-sonnet-4-6',
        max_tokens: 100,
        messages: [
          {
            role: 'user',
            content: prompt,
          },
        ],
      }),
    });

    const responseBody = await response.json().catch(() => ({}));
    if (!response.ok) {
      console.error('Claude complexity request failed with status:', response.status);
      return res.status(502).json({ error: 'Complexity analysis is temporarily unavailable.' });
    }

    const text = responseBody.content?.find((block) => block.type === 'text')?.text;
    if (typeof text !== 'string') {
      throw new Error('Claude returned no text content');
    }

    return res.status(200).json(normalizeComplexity(text));
  } catch (error) {
    console.error('Error analyzing task complexity:', error.message);
    return res.status(502).json({ error: 'Complexity analysis is temporarily unavailable.' });
  }
});

router.post('/generate-description', protect, async (req, res) => {
  try {
    const { title } = req.body;

    if (typeof title !== 'string' || !title.trim() || title.length > 100) {
      return res.status(400).json({ error: 'A task title within 100 characters is required to generate a description.' });
    }

    const prompt = `Write a concise, professional, 2-3 sentence task description for a task titled: "${title}". Output only the description text without extra formatting or quotes.`;

    const response = await ai.models.generateContent({
      model: 'gemini-2.5-flash',
      contents: prompt,
    });

    const description = response.text ? response.text.trim() : '';

    return res.status(200).json({ description });
  } catch (error) {
    console.error('Error generating description with AI:', error);
    const isInvalidKey = /API_KEY_INVALID|API key not valid/i.test(error?.message || '');
    return res.status(isInvalidKey ? 503 : 500).json({
      error: isInvalidKey
        ? 'Gemini API key is invalid. Update GEMINI_API_KEY in server/.env.'
        : 'Failed to generate task description.',
    });
  }
});


router.post('/suggest-tags', protect, async (req,res) =>{
try {
  const { code } = req.body;
  if(typeof code !== 'string' || code.trim().length === 0 || code.length > 10000){
    return res.status(400).json({error:'A code snippet within 10,000 characters is required for tag generation'});
  }
  const systemPrompt =`You are a code tagging assistant. Analyze the given code snippet and return exactly 2-3 short, relevant tags.

Rules:
- Tags must reflect the snippet's actual language, framework, or core concept (e.g. "javascript", "react-hooks", "recursion", "async-await", "sql-join")
- Prefer specific tags over generic ones (avoid just "code" or "programming")
- Use lowercase, hyphenated format (e.g. "error-handling" not "Error Handling")
- Return ONLY a raw JSON array of strings, nothing else — no markdown, no explanation, no code fences

Example output: ["python", "list-comprehension", "data-processing"]`;

const userPrompt =`Code snippet:\n\n${code}`;

const fullPrompt =`${systemPrompt}\n\n${userPrompt}`;

const response = await ai.models.generateContent({
  model:'gemini-2.5-flash',
  contents:fullPrompt,
})
const rawResponseText = response.text ? response.text.trim() : '[]';

const cleanedResponseText = rawResponseText.replace(/```json|```/g,'').trim();

let parsedTags;
try{
  parsedTags = JSON.parse(cleanedResponseText);

}catch(err){
  const match = cleanedResponseText.match(/\[.*\]/s);
  parsedTags = match ? JSON.parse(match[0]) : [];
}
let suggestedTags = parsedTags;
if(!Array.isArray(suggestedTags)) suggestedTags = [];

suggestedTags = suggestedTags
  .filter(t => typeof t === 'string' && t.trim().length > 0)
  .map(t => t.trim().toLowerCase())
  .filter((t,i,arr)=> arr.indexOf(t) === i)
  .slice(0,3)

  return res.status(200).json({tags:suggestedTags});
}catch(err){
  console.error('Error generating tags with AI:',err);
  const isInvalidKey = /API_KEY_INVALID|API key not valid/i.test(err?.message || '');
  return res.status(isInvalidKey ? 503 : 500).json({
    error: isInvalidKey
      ? 'Gemini API key is invalid. Update GEMINI_API_KEY in server/.env.'
      : 'Failed to generate tag suggestions',
  });
}

})

router.post('/review-diff', protect, async (req, res) => {
  try {
    const { title = '', diff = '' } = req.body || {};
    if (typeof diff !== 'string' || !diff.trim() || diff.length > 12000) {
      return res.status(400).json({
        error: 'A code diff (1 to 12,000 characters) is required for AI review.',
      });
    }
    if (!process.env.GEMINI_API_KEY) {
      return res.status(503).json({ error: 'GEMINI_API_KEY is not configured.' });
    }

    const prompt = `You are a senior code reviewer. Review this git diff / code change and return STRICT JSON only (no markdown fences) with this exact shape:
{"risk":"low"|"medium"|"high","summary":"one concise sentence","checks":["specific review check 1","specific review check 2","specific review check 3"]}

Task Title: ${String(title || 'Code Review').slice(0, 120)}
Diff:
${diff.trim()}`;

    const response = await ai.models.generateContent({
      model: 'gemini-2.5-flash',
      contents: prompt,
    });
    const raw = stripMarkdownCodeFences(response.text || '{}');
    let parsed = {};
    try {
      parsed = JSON.parse(raw);
    } catch {
      const match = raw.match(/\{[\s\S]*\}/);
      parsed = match ? JSON.parse(match[0]) : {};
    }

    const risk = ['low', 'medium', 'high'].includes(String(parsed.risk).toLowerCase())
      ? String(parsed.risk).toLowerCase()
      : 'medium';
    const summary =
      typeof parsed.summary === 'string' && parsed.summary.trim()
        ? parsed.summary.trim().slice(0, 260)
        : 'Review changes for edge cases, auth checks, and regression coverage.';
    const checks = Array.isArray(parsed.checks)
      ? parsed.checks
          .filter((c) => typeof c === 'string' && c.trim())
          .map((c) => c.trim().slice(0, 180))
          .slice(0, 5)
      : ['Verify error handling and edge cases', 'Check auth & validation paths'];

    return res.status(200).json({ risk, summary, checks });
  } catch (err) {
    console.error('Error reviewing diff with AI:', err);
    const isInvalidKey = /API_KEY_INVALID|API key not valid/i.test(err?.message || '');
    return res.status(isInvalidKey ? 503 : 500).json({
      error: isInvalidKey
        ? 'Gemini API key is invalid. Update GEMINI_API_KEY in server/.env.'
        : 'Failed to generate AI diff review.',
    });
  }
});

module.exports = router;
