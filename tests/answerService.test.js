import { describe, it, expect, beforeEach } from 'vitest';
import mongoose from 'mongoose';
import Question from '../src/models/Question.js';
import Answer from '../src/models/Answer.js';
import User from '../src/models/User.js';
import {
  getAnswersByQuestionIdService,
  createAnswerService,
  updateAnswerService,
  deleteAnswerService,
  upvoteAnswerService,
  downvoteAnswerService,
} from '../src/services/answerService.js';

describe('Answer Service', () => {
  let user, otherUser, adminUser, question;

  beforeEach(async () => {
    await Question.deleteMany({});
    await Answer.deleteMany({});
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

    question = await Question.create({
      title: 'Test Question',
      description: 'Test Description',
      author: user._id,
    });
  });

  describe('getAnswersByQuestionIdService', () => {
    it('should return all answers for a question with populated author', async () => {
      await Answer.create({
        questionId: question._id,
        answerText: 'Answer 1',
        author: user._id,
      });
      await Answer.create({
        questionId: question._id,
        answerText: 'Answer 2',
        author: otherUser._id,
      });

      const result = await getAnswersByQuestionIdService(question._id);

      expect(result).toHaveLength(2);
      expect(result[0].author.name).toBeDefined();
    });

    it('should throw 404 if no answers found for the question', async () => {
      await expect(
        getAnswersByQuestionIdService(question._id)
      ).rejects.toThrow('No answers found for this question');
    });

    it('should throw 404 with correct statusCode', async () => {
      try {
        await getAnswersByQuestionIdService(question._id);
      } catch (err) {
        expect(err.statusCode).toBe(404);
      }
    });
  });

  describe('createAnswerService', () => {
    it('should create an answer for an existing question', async () => {
      const result = await createAnswerService(question._id, 'My answer', otherUser._id);

      expect(result.answerText).toBe('My answer');
      expect(result.questionId.toString()).toBe(question._id.toString());
      expect(result.author._id.toString()).toBe(otherUser._id.toString());
      expect(result.author.name).toBe('Other User');
    });

    it('should throw 404 if question does not exist', async () => {
      const fakeId = new mongoose.Types.ObjectId();
      await expect(
        createAnswerService(fakeId, 'My answer', otherUser._id)
      ).rejects.toThrow('Question not found');
    });
  });

  describe('updateAnswerService', () => {
    it('should update answer if user is the owner', async () => {
      const answer = await Answer.create({
        questionId: question._id,
        answerText: 'Original answer',
        author: otherUser._id,
      });

      const loggedInUser = { id: otherUser._id, isAdmin: false };
      const result = await updateAnswerService(answer._id, 'Updated answer', loggedInUser);

      expect(result.answerText).toBe('Updated answer');
    });

    it('should allow admin to update any answer', async () => {
      const answer = await Answer.create({
        questionId: question._id,
        answerText: 'Original answer',
        author: otherUser._id,
      });

      const loggedInUser = { id: adminUser._id, isAdmin: true };
      const result = await updateAnswerService(answer._id, 'Admin updated', loggedInUser);

      expect(result.answerText).toBe('Admin updated');
    });

    it('should throw 403 if user is not the owner or admin', async () => {
      const answer = await Answer.create({
        questionId: question._id,
        answerText: 'Original answer',
        author: otherUser._id,
      });

      const loggedInUser = { id: user._id, isAdmin: false };
      await expect(
        updateAnswerService(answer._id, 'Hack', loggedInUser)
      ).rejects.toThrow('You are not authorized to update this answer');
    });

    it('should throw 404 if answer not found', async () => {
      const fakeId = new mongoose.Types.ObjectId();
      const loggedInUser = { id: user._id, isAdmin: false };
      await expect(
        updateAnswerService(fakeId, 'Text', loggedInUser)
      ).rejects.toThrow('Answer not found');
    });
  });

  describe('deleteAnswerService', () => {
    it('should delete answer if user is the owner', async () => {
      const answer = await Answer.create({
        questionId: question._id,
        answerText: 'To delete',
        author: otherUser._id,
      });

      const loggedInUser = { id: otherUser._id, isAdmin: false };
      await deleteAnswerService(answer._id, loggedInUser);

      const deleted = await Answer.findById(answer._id);
      expect(deleted).toBeNull();
    });

    it('should throw 403 if user is not the owner or admin', async () => {
      const answer = await Answer.create({
        questionId: question._id,
        answerText: 'To delete',
        author: otherUser._id,
      });

      const loggedInUser = { id: user._id, isAdmin: false };
      await expect(
        deleteAnswerService(answer._id, loggedInUser)
      ).rejects.toThrow('You are not authorized to delete this answer');
    });

    it('should throw 404 if answer not found', async () => {
      const fakeId = new mongoose.Types.ObjectId();
      const loggedInUser = { id: user._id, isAdmin: false };
      await expect(
        deleteAnswerService(fakeId, loggedInUser)
      ).rejects.toThrow('Answer not found');
    });
  });

  describe('upvoteAnswerService', () => {
    it('should upvote an answer', async () => {
      const answer = await Answer.create({
        questionId: question._id,
        answerText: 'Vote me',
        author: otherUser._id,
      });

      const result = await upvoteAnswerService(answer._id, user._id);

      expect(result.voteCount).toBe(1);
      expect(result.upvotes).toHaveLength(1);
    });
  });

  describe('downvoteAnswerService', () => {
    it('should downvote an answer', async () => {
      const answer = await Answer.create({
        questionId: question._id,
        answerText: 'Vote me',
        author: otherUser._id,
      });

      const result = await downvoteAnswerService(answer._id, user._id);

      expect(result.voteCount).toBe(-1);
      expect(result.downvotes).toHaveLength(1);
    });
  });
});
