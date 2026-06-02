import { describe, it, expect, beforeEach } from 'vitest';
import mongoose from 'mongoose';
import Question from '../src/models/Question.js';
import Answer from '../src/models/Answer.js';
import Tag from '../src/models/Tag.js';
import User from '../src/models/User.js';
import {
  getAllQuestionsService,
  getQuestionByIdService,
  createQuestionService,
  updateQuestionService,
  deleteQuestionService,
  upvoteQuestionService,
  downvoteQuestionService,
} from '../src/services/questionService.js';

describe('Question Service', () => {
  let user, otherUser, adminUser, tag1, tag2;

  beforeEach(async () => {
    await Question.deleteMany({});
    await Answer.deleteMany({});
    await Tag.deleteMany({});
    await User.deleteMany({});

    user = await User.create({
      name: 'Test User',
      email: 'test@example.com',
      password: 'hashedpassword123',
    });

    otherUser = await User.create({
      name: 'Other User',
      email: 'other@example.com',
      password: 'hashedpassword123',
    });

    adminUser = await User.create({
      name: 'Admin User',
      email: 'admin@example.com',
      password: 'hashedpassword123',
      isAdmin: true,
    });

    tag1 = await Tag.create({ name: 'javascript' });
    tag2 = await Tag.create({ name: 'nodejs' });
  });

  describe('getAllQuestionsService', () => {
    it('should return all questions with author, tags, and answerCount', async () => {
      const question = await Question.create({
        title: 'Test Question',
        description: 'Test Description',
        tags: [tag1._id],
        author: user._id,
      });

      await Answer.create({
        questionId: question._id,
        answerText: 'An answer',
        author: otherUser._id,
      });

      const result = await getAllQuestionsService();

      expect(result).toHaveLength(1);
      expect(result[0].title).toBe('Test Question');
      expect(result[0].author.name).toBe('Test User');
      expect(result[0].tags[0].name).toBe('javascript');
      expect(result[0].answerCount).toBe(1);
    });

    it('should throw 404 if no questions found', async () => {
      await expect(getAllQuestionsService()).rejects.toThrow('No questions found');
    });
  });

  describe('getQuestionByIdService', () => {
    it('should return question with incremented views and answers', async () => {
      const question = await Question.create({
        title: 'Test Question',
        description: 'Test Description',
        tags: [tag1._id],
        author: user._id,
      });

      await Answer.create({
        questionId: question._id,
        answerText: 'An answer',
        author: otherUser._id,
      });

      const result = await getQuestionByIdService(question._id);

      expect(result.title).toBe('Test Question');
      expect(result.views).toBe(1);
      expect(result.author.name).toBe('Test User');
      expect(result.answers).toHaveLength(1);
      expect(result.answers[0].answerText).toBe('An answer');
    });

    it('should throw 404 if question not found', async () => {
      const fakeId = new mongoose.Types.ObjectId();
      await expect(getQuestionByIdService(fakeId)).rejects.toThrow('Question not found');
    });
  });

  describe('createQuestionService', () => {
    it('should create a question with resolved tags', async () => {
      const result = await createQuestionService(
        'New Question',
        'New Description',
        'javascript,react',
        user._id
      );

      expect(result.title).toBe('New Question');
      expect(result.description).toBe('New Description');
      expect(result.tags).toHaveLength(2);
      expect(result.author.toString()).toBe(user._id.toString());

      // Verify 'react' tag was created
      const reactTag = await Tag.findOne({ name: 'react' });
      expect(reactTag).not.toBeNull();
    });

    it('should reuse existing tags', async () => {
      await createQuestionService(
        'New Question',
        'New Description',
        'javascript',
        user._id
      );

      const tags = await Tag.find({ name: 'javascript' });
      expect(tags).toHaveLength(1);
    });
  });

  describe('updateQuestionService', () => {
    it('should update question if user is the owner', async () => {
      const question = await Question.create({
        title: 'Original Title',
        description: 'Original Description',
        tags: [tag1._id],
        author: user._id,
      });

      const loggedInUser = { id: user._id, isAdmin: false };
      const result = await updateQuestionService(
        question._id,
        'Updated Title',
        'Updated Description',
        'nodejs',
        loggedInUser
      );

      expect(result.title).toBe('Updated Title');
      expect(result.description).toBe('Updated Description');
    });

    it('should allow admin to update any question', async () => {
      const question = await Question.create({
        title: 'Original Title',
        description: 'Original Description',
        tags: [tag1._id],
        author: user._id,
      });

      const loggedInUser = { id: adminUser._id, isAdmin: true };
      const result = await updateQuestionService(
        question._id,
        'Admin Updated',
        'Admin Description',
        'nodejs',
        loggedInUser
      );

      expect(result.title).toBe('Admin Updated');
    });

    it('should throw 403 if user is not the owner or admin', async () => {
      const question = await Question.create({
        title: 'Original Title',
        description: 'Original Description',
        tags: [tag1._id],
        author: user._id,
      });

      const loggedInUser = { id: otherUser._id, isAdmin: false };
      await expect(
        updateQuestionService(question._id, 'Hack', 'Hack', 'hack', loggedInUser)
      ).rejects.toThrow('You are not authorized to update this question');
    });

    it('should throw 404 if question not found', async () => {
      const fakeId = new mongoose.Types.ObjectId();
      const loggedInUser = { id: user._id, isAdmin: false };
      await expect(
        updateQuestionService(fakeId, 'Title', 'Desc', 'tag', loggedInUser)
      ).rejects.toThrow('Question not found');
    });
  });

  describe('deleteQuestionService', () => {
    it('should delete question and its answers if user is owner', async () => {
      const question = await Question.create({
        title: 'To Delete',
        description: 'Delete me',
        tags: [tag1._id],
        author: user._id,
      });

      await Answer.create({
        questionId: question._id,
        answerText: 'An answer',
        author: otherUser._id,
      });

      const loggedInUser = { id: user._id, isAdmin: false };
      await deleteQuestionService(question._id, loggedInUser);

      const deletedQuestion = await Question.findById(question._id);
      const remainingAnswers = await Answer.find({ questionId: question._id });

      expect(deletedQuestion).toBeNull();
      expect(remainingAnswers).toHaveLength(0);
    });

    it('should throw 403 if user is not the owner or admin', async () => {
      const question = await Question.create({
        title: 'To Delete',
        description: 'Delete me',
        tags: [tag1._id],
        author: user._id,
      });

      const loggedInUser = { id: otherUser._id, isAdmin: false };
      await expect(
        deleteQuestionService(question._id, loggedInUser)
      ).rejects.toThrow('You are not authorized to delete this question');
    });

    it('should throw 404 if question not found', async () => {
      const fakeId = new mongoose.Types.ObjectId();
      const loggedInUser = { id: user._id, isAdmin: false };
      await expect(
        deleteQuestionService(fakeId, loggedInUser)
      ).rejects.toThrow('Question not found');
    });
  });

  describe('upvoteQuestionService', () => {
    it('should upvote a question', async () => {
      const question = await Question.create({
        title: 'Vote Me',
        description: 'Please vote',
        tags: [tag1._id],
        author: user._id,
      });

      const result = await upvoteQuestionService(question._id, otherUser._id);

      expect(result.voteCount).toBe(1);
      expect(result.upvotes).toHaveLength(1);
    });
  });

  describe('downvoteQuestionService', () => {
    it('should downvote a question', async () => {
      const question = await Question.create({
        title: 'Vote Me',
        description: 'Please vote',
        tags: [tag1._id],
        author: user._id,
      });

      const result = await downvoteQuestionService(question._id, otherUser._id);

      expect(result.voteCount).toBe(-1);
      expect(result.downvotes).toHaveLength(1);
    });
  });
});
