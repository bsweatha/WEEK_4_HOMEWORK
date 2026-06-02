import { describe, it, expect, beforeEach } from 'vitest';
import request from 'supertest';
import mongoose from 'mongoose';
import jwt from 'jsonwebtoken';
import app from '../src/app.js';
import Question from '../src/models/Question.js';
import Answer from '../src/models/Answer.js';
import Tag from '../src/models/Tag.js';
import User from '../src/models/User.js';

// Set JWT_SECRET for tests
process.env.JWT_SECRET = process.env.JWT_SECRET || 'test-secret';

const generateToken = (user) => {
  return jwt.sign({ id: user._id, isAdmin: user.isAdmin }, process.env.JWT_SECRET, {
    expiresIn: '1h',
  });
};

describe('Questions API Integration', () => {
  let user, otherUser, adminUser, token, otherToken, adminToken, tag1;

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

    token = generateToken(user);
    otherToken = generateToken(otherUser);
    adminToken = generateToken(adminUser);

    tag1 = await Tag.create({ name: 'javascript' });
  });

  describe('GET /api/questions', () => {
    it('should return all questions with 200', async () => {
      await Question.create({
        title: 'Test Question',
        description: 'Test Description',
        tags: [tag1._id],
        author: user._id,
      });

      const res = await request(app).get('/api/questions');

      expect(res.status).toBe(200);
      expect(res.body.success).toBe(true);
      expect(res.body.data).toHaveLength(1);
      expect(res.body.data[0].title).toBe('Test Question');
      expect(res.body.data[0].answerCount).toBe(0);
    });

    it('should return 404 when no questions exist', async () => {
      const res = await request(app).get('/api/questions');

      expect(res.status).toBe(404);
      expect(res.body.success).toBe(false);
    });
  });

  describe('GET /api/questions/:id', () => {
    it('should return a question by id with 200', async () => {
      const question = await Question.create({
        title: 'Test Question',
        description: 'Test Description',
        tags: [tag1._id],
        author: user._id,
      });

      const res = await request(app).get(`/api/questions/${question._id}`);

      expect(res.status).toBe(200);
      expect(res.body.data.title).toBe('Test Question');
      expect(res.body.data.views).toBe(1);
      expect(res.body.data.answers).toEqual([]);
    });

    it('should return 404 for non-existent question', async () => {
      const fakeId = new mongoose.Types.ObjectId();
      const res = await request(app).get(`/api/questions/${fakeId}`);

      expect(res.status).toBe(404);
    });
  });

  describe('POST /api/questions', () => {
    it('should create a question with 201 when authenticated', async () => {
      const res = await request(app)
        .post('/api/questions')
        .set('Authorization', `Bearer ${token}`)
        .send({
          title: 'New Question',
          description: 'New Description',
          tags: 'javascript,react',
        });

      expect(res.status).toBe(201);
      expect(res.body.success).toBe(true);
      expect(res.body.data.title).toBe('New Question');
    });

    it('should return 401 without authentication', async () => {
      const res = await request(app)
        .post('/api/questions')
        .send({
          title: 'New Question',
          description: 'New Description',
          tags: 'javascript',
        });

      expect(res.status).toBe(401);
    });
  });

  describe('PUT /api/questions/:id', () => {
    it('should update question if owner', async () => {
      const question = await Question.create({
        title: 'Original',
        description: 'Original',
        tags: [tag1._id],
        author: user._id,
      });

      const res = await request(app)
        .put(`/api/questions/${question._id}`)
        .set('Authorization', `Bearer ${token}`)
        .send({
          title: 'Updated',
          description: 'Updated',
          tags: 'nodejs',
        });

      expect(res.status).toBe(200);
      expect(res.body.data.title).toBe('Updated');
    });

    it('should return 403 if not owner', async () => {
      const question = await Question.create({
        title: 'Original',
        description: 'Original',
        tags: [tag1._id],
        author: user._id,
      });

      const res = await request(app)
        .put(`/api/questions/${question._id}`)
        .set('Authorization', `Bearer ${otherToken}`)
        .send({
          title: 'Hack',
          description: 'Hack',
          tags: 'hack',
        });

      expect(res.status).toBe(403);
    });
  });

  describe('DELETE /api/questions/:id', () => {
    it('should delete question and answers if owner', async () => {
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

      const res = await request(app)
        .delete(`/api/questions/${question._id}`)
        .set('Authorization', `Bearer ${token}`);

      expect(res.status).toBe(200);

      const remainingAnswers = await Answer.find({ questionId: question._id });
      expect(remainingAnswers).toHaveLength(0);
    });

    it('should return 403 if not owner', async () => {
      const question = await Question.create({
        title: 'To Delete',
        description: 'Delete me',
        tags: [tag1._id],
        author: user._id,
      });

      const res = await request(app)
        .delete(`/api/questions/${question._id}`)
        .set('Authorization', `Bearer ${otherToken}`);

      expect(res.status).toBe(403);
    });
  });

  describe('POST /api/questions/:id/upvote', () => {
    it('should upvote a question', async () => {
      const question = await Question.create({
        title: 'Vote Me',
        description: 'Please vote',
        tags: [tag1._id],
        author: user._id,
      });

      const res = await request(app)
        .post(`/api/questions/${question._id}/upvote`)
        .set('Authorization', `Bearer ${otherToken}`);

      expect(res.status).toBe(200);
      expect(res.body.data.voteCount).toBe(1);
    });
  });

  describe('POST /api/questions/:id/downvote', () => {
    it('should downvote a question', async () => {
      const question = await Question.create({
        title: 'Vote Me',
        description: 'Please vote',
        tags: [tag1._id],
        author: user._id,
      });

      const res = await request(app)
        .post(`/api/questions/${question._id}/downvote`)
        .set('Authorization', `Bearer ${otherToken}`);

      expect(res.status).toBe(200);
      expect(res.body.data.voteCount).toBe(-1);
    });
  });

  describe('GET /api/questions/:questionId/answers', () => {
    it('should return answers for a question with 200', async () => {
      const question = await Question.create({
        title: 'Q',
        description: 'D',
        tags: [],
        author: user._id,
      });
      await Answer.create({
        questionId: question._id,
        answerText: 'Answer 1',
        author: otherUser._id,
      });

      const res = await request(app).get(`/api/questions/${question._id}/answers`);

      expect(res.status).toBe(200);
      expect(res.body.success).toBe(true);
      expect(res.body.data).toHaveLength(1);
      expect(res.body.data[0].author.name).toBe('Other User');
    });

    it('should return 404 if no answers exist for question', async () => {
      const question = await Question.create({
        title: 'Q',
        description: 'D',
        tags: [],
        author: user._id,
      });

      const res = await request(app).get(`/api/questions/${question._id}/answers`);

      expect(res.status).toBe(404);
    });

    it('should be accessible without authentication (public)', async () => {
      const question = await Question.create({
        title: 'Q',
        description: 'D',
        tags: [],
        author: user._id,
      });
      await Answer.create({
        questionId: question._id,
        answerText: 'Public answer',
        author: user._id,
      });

      const res = await request(app).get(`/api/questions/${question._id}/answers`);

      expect(res.status).toBe(200);
    });
  });

  describe('POST /api/questions/:questionId/answers', () => {
    it('should create an answer with 201 when authenticated', async () => {
      const question = await Question.create({
        title: 'Q',
        description: 'D',
        tags: [],
        author: user._id,
      });

      const res = await request(app)
        .post(`/api/questions/${question._id}/answers`)
        .set('Authorization', `Bearer ${otherToken}`)
        .send({ answerText: 'My answer' });

      expect(res.status).toBe(201);
      expect(res.body.data.answerText).toBe('My answer');
      expect(res.body.data.author.name).toBe('Other User');
    });

    it('should return 401 without authentication', async () => {
      const question = await Question.create({
        title: 'Q',
        description: 'D',
        tags: [],
        author: user._id,
      });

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
});
