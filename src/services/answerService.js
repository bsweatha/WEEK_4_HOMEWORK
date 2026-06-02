import Answer from '../models/Answer.js';
import Question from '../models/Question.js';
import { createAppError } from '../utils/createAppError.js';
import { handleVote } from './voteService.js';

// Phase 1: Get all answers for a question by questionId
export const getAnswersByQuestionIdService = async (questionId) => {
  const answers = await Answer.find({ questionId })
    .populate({ path: 'author', select: 'name' })
    .sort({ createdAt: -1 });

  if (!answers || answers.length === 0) {
    throw createAppError('No answers found for this question', 404);
  }

  return answers;
};

// Phase 2: Create an answer for a question
export const createAnswerService = async (questionId, answerText, author) => {
  const question = await Question.findById(questionId);
  if (!question) {
    throw createAppError('Question not found', 404);
  }

  const answer = await Answer.create({ questionId, answerText, author });
  const populatedAnswer = await answer.populate({ path: 'author', select: 'name' });

  return populatedAnswer;
};

// Phase 3: Update an answer (ownership/admin check)
export const updateAnswerService = async (answerId, answerText, loggedInUser) => {
  const answer = await Answer.findById(answerId);

  if (!answer) {
    throw createAppError('Answer not found', 404);
  }

  if (answer.author.toString() !== loggedInUser.id.toString() && !loggedInUser.isAdmin) {
    throw createAppError('You are not authorized to update this answer', 403);
  }

  answer.answerText = answerText;
  await answer.save();
  return answer;
};

// Phase 4: Delete an answer (ownership/admin check)
export const deleteAnswerService = async (answerId, loggedInUser) => {
  const answer = await Answer.findById(answerId);

  if (!answer) {
    throw createAppError('Answer not found', 404);
  }

  if (answer.author.toString() !== loggedInUser.id.toString() && !loggedInUser.isAdmin) {
    throw createAppError('You are not authorized to delete this answer', 403);
  }

  await Answer.findByIdAndDelete(answerId);
  return answer;
};

// Phase 5: Upvote an answer
export const upvoteAnswerService = async (answerId, userId) => {
  const result = await handleVote(Answer, answerId, userId, 'upvote');

  if (!result) {
    throw createAppError('Vote operation failed', 400);
  }

  return result;
};

// Phase 5: Downvote an answer
export const downvoteAnswerService = async (answerId, userId) => {
  const result = await handleVote(Answer, answerId, userId, 'downvote');

  if (!result) {
    throw createAppError('Vote operation failed', 400);
  }

  return result;
};