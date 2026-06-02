import Question from '../models/Question.js';
import Answer from '../models/Answer.js';
import Tag from '../models/Tag.js';
import { createAppError } from '../utils/createAppError.js';
import { handleVote } from './voteService.js';

// Phase 1: Fetch all questions with author, tags, and answerCount
export const getAllQuestionsService = async () => {
  const questions = await Question.find({})
    .populate({ path: 'author', select: 'name' })
    .populate('tags')
    .sort({ createdAt: -1 });

  if (!questions || questions.length === 0) {
    throw createAppError('No questions found', 404);
  }

  const questionsWithCount = await Promise.all(
    questions.map(async (q) => {
      const answerCount = await Answer.countDocuments({ questionId: q._id });
      return { ...(q.toObject?.() ?? q), answerCount };
    })
  );

  return questionsWithCount;
};

// Phase 2: Fetch question by ID, increment views, attach answers
export const getQuestionByIdService = async (id) => {
  const question = await Question.findByIdAndUpdate(
    id,
    { $inc: { views: 1 } },
    { new: true }
  )
    .populate({ path: 'author', select: 'name' })
    .populate('tags');

  if (!question) {
    throw createAppError('Question not found', 404);
  }

  const answers = await Answer.find({ questionId: id })
    .populate({ path: 'author', select: 'name' })
    .sort({ createdAt: -1 });

  const questionObj = question.toObject();
  questionObj.answers = answers;

  return questionObj;
};

// Phase 3: Create a new question, resolve tags from comma-separated string
export const createQuestionService = async (title, description, tags, author) => {
  const tagNames = tags.split(',').map((t) => t.trim()).filter(Boolean);

  const tagIds = await Promise.all(
    tagNames.map(async (name) => {
      let tag = await Tag.findOne({ name });
      if (!tag) {
        tag = await Tag.create({ name });
      }
      return tag._id;
    })
  );

  const question = await Question.create({
    title,
    description,
    tags: tagIds,
    author,
  });

  return question;
};

// Phase 4: Update a question (ownership/admin check, resolve tags)
export const updateQuestionService = async (id, title, description, tags, loggedInUser) => {
  const question = await Question.findById(id);

  if (!question) {
    throw createAppError('Question not found', 404);
  }

  if (question.author.toString() !== loggedInUser.id.toString() && !loggedInUser.isAdmin) {
    throw createAppError('You are not authorized to update this question', 403);
  }

  const tagNames = tags.split(',').map((t) => t.trim()).filter(Boolean);

  const tagIds = await Promise.all(
    tagNames.map(async (name) => {
      let tag = await Tag.findOne({ name });
      if (!tag) {
        tag = await Tag.create({ name });
      }
      return tag._id;
    })
  );

  question.title = title;
  question.description = description;
  question.tags = tagIds;

  await question.save();
  return question;
};

// Phase 5: Delete a question and all its answers (ownership/admin check)
export const deleteQuestionService = async (id, loggedInUser) => {
  const question = await Question.findById(id);

  if (!question) {
    throw createAppError('Question not found', 404);
  }

  if (question.author.toString() !== loggedInUser.id.toString() && !loggedInUser.isAdmin) {
    throw createAppError('You are not authorized to delete this question', 403);
  }

  await Answer.deleteMany({ questionId: id });
  await Question.findByIdAndDelete(id);

  return question;
};

// Phase 6: Upvote a question
export const upvoteQuestionService = async (questionId, userId) => {
  const result = await handleVote(Question, questionId, userId, 'upvote');

  if (!result) {
    throw createAppError('Vote operation failed', 400);
  }

  return result;
};

// Phase 6: Downvote a question
export const downvoteQuestionService = async (questionId, userId) => {
  const result = await handleVote(Question, questionId, userId, 'downvote');

  if (!result) {
    throw createAppError('Vote operation failed', 400);
  }

  return result;
};