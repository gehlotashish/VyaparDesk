import {
  askVyaparAi,
  generateExecutiveBrief,
  getGeminiConfig,
  parseBillImageWithAi,
} from '../services/aiService.js';
import { asyncHandler } from '../utils/asyncHandler.js';
import { sendSuccess } from '../utils/apiResponse.js';

export const getAiStatus = asyncHandler(async (_req, res) => {
  const { configured, model, availableModels } = getGeminiConfig();
  return sendSuccess(res, { configured, model, availableModels });
});

export const getAiBrief = asyncHandler(async (req, res) => {
  const result = await generateExecutiveBrief(req.user.sub, req.body?.model);
  return sendSuccess(res, result);
});

export const postAskAi = asyncHandler(async (req, res) => {
  const result = await askVyaparAi(req.user.sub, req.body?.question, req.body?.model);
  return sendSuccess(res, result);
});

export const postParseBillImage = asyncHandler(async (req, res) => {
  const result = await parseBillImageWithAi(req.user.sub, {
    imageBase64: req.body?.imageBase64,
    mimeType: req.body?.mimeType,
    model: req.body?.model,
  });
  return sendSuccess(res, result);
});
