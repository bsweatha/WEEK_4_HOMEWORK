import { describe, it, expect, beforeEach } from 'vitest';
import request from 'supertest';
import mongoose from 'mongoose';
import jwt from 'jsonwebtoken';
import app from '../src/app.js';
import Question from '../src/models/Question.js';
import Answer from '../src/models/Answer.js';
import User from '../src/models/User.js';

// Set JWT_SECRET for tests
process.env.JWT_SECRET = process.env.JWT_SECRET || 'test-secret';

const generateToken = (user) => {
  return jwt.sign({ id: user._id, isAdmin: user.isAdmin }, process.env.JWT_SECRET, {
    expiresIn: '1h',
  });
};

describe('Answers API Integration', () => {
  let user, otherUser, adminUser, token, otherToken, adminToken, question;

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

    token = generateToken(user);
    otherToken = generateToken(otherUser);
    adminToken = generateToken(adminUser);

    question = await Question.create({
      title: 'Test Question',
      description: 'Test Description',
      author: user._id,
    });
  });

  describe('POST /api/questions/:questionId/answers', () => {
    it('should create an answer with 201 when authenticated', async () => {
      const res = await request(app)
        .post(`/api/questions/${question._id}/answers`)
        .set('Authorization', `Bearer ${otherToken}`)
        .send({ answerText: 'My answer to this question' });

      expect(res.status).toBe(201);
      expect(res.body.success).toBe(true);
      expect(res.body.data.answerText).toBe('My answer to this question');
    });

    it('should return 401 without authentication', async () => {
      const res = await request(app)
        .post(`/api/questions/${question._id}/answers`)
        .send({ answerText: 'My answer' });

      expect(res.status).toBe(401);
    });

    it('should return 404 for non-existent question', async () => {
      const fakeId = new mongoose.Types.ObjectId();
      const res = await request(app)
        .post(`/api/questions/${fakeId}/answers`)
        .set('Authorization', `Bearer ${token}`)
        .send({ answerText: 'My answer' });

      expect(res.status).toBe(404);
    });
  });

  describe('PUT /api/answers/:answerId', () => {
    it('should update answer if owner', async () => {
      const answer = await Answer.create({
        questionId: question._id,
        answerText: 'Original answer',
        author: otherUser._id,
      });

      const res = await request(app)
        .put(`/api/answers/${answer._id}`)
        .set('Authorization', `Bearer ${otherToken}`)
        .send({ answerText: 'Updated answer' });

      expect(res.status).toBe(200);
      expect(res.body.data.answerText).toBe('Updated answer');
    });

    it('should return 403 if not owner', async () => {
      const answer = await Answer.create({
        questionId: question._id,
        answerText: 'Original answer',
        author: otherUser._id,
      });

      const res = await request(app)
        .put(`/api/answers/${answer._id}`)
        .set('Authorization', `Bearer ${token}`)
        .send({ answerText: 'Hack' });

      expect(res.status).toBe(403);
    });
  });

  describe('DELETE /api/answers/:answerId', () => {
    it('should delete answer if owner', async () => {
      const answer = await Answer.create({
        questionId: question._id,
        answerText: 'To delete',
        author: otherUser._id,
      });

      const res = await request(app)
        .delete(`/api/answers/${answer._id}`)
        .set('Authorization', `Bearer ${otherToken}`);

      expect(res.status).toBe(200);

      const deleted = await Answer.findById(answer._id);
      expect(deleted).toBeNull();
    });

    it('should return 403 if not owner', async () => {
      const answer = await Answer.create({
        questionId: question._id,
        answerText: 'To delete',
        author: otherUser._id,
      });

      const res = await request(app)
        .delete(`/api/answers/${answer._id}`)
        .set('Authorization', `Bearer ${token}`);

      expect(res.status).toBe(403);
    });
  });

  describe('POST /api/answers/:answerId/upvote', () => {
    it('should upvote an answer', async () => {
      const answer = await Answer.create({
        questionId: question._id,
        answerText: 'Vote me',
        author: otherUser._id,
      });

      const res = await request(app)
        .post(`/api/answers/${answer._id}/upvote`)
        .set('Authorization', `Bearer ${token}`);

      expect(res.status).toBe(200);
      expect(res.body.data.voteCount).toBe(1);
    });
  });

  describe('POST /api/answers/:answerId/downvote', () => {
    it('should downvote an answer', async () => {
      const answer = await Answer.create({
        questionId: question._id,
        answerText: 'Vote me',
        author: otherUser._id,
      });

      const res = await request(app)
        .post(`/api/answers/${answer._id}/downvote`)
        .set('Authorization', `Bearer ${token}`);

      expect(res.status).toBe(200);
      expect(res.body.data.voteCount).toBe(-1);
    });
  });
});
