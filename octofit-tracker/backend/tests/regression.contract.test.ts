import { afterAll, beforeAll, beforeEach, describe, expect, it } from 'vitest';
import request from 'supertest';
import { MongoMemoryServer } from 'mongodb-memory-server';
import mongoose from 'mongoose';
import { createApp } from '../src/app.js';
import { Activity, Team, User, Workout } from '../src/models/index.js';

let mongo: MongoMemoryServer;
const app = createApp();

beforeAll(async () => {
  mongo = await MongoMemoryServer.create();
  await mongoose.connect(mongo.getUri());
}, 60_000);

afterAll(async () => {
  await mongoose.disconnect();
  await mongo.stop();
});

beforeEach(async () => {
  await Promise.all([
    Activity.deleteMany({}),
    Team.deleteMany({}),
    User.deleteMany({}),
    Workout.deleteMany({}),
  ]);
});

describe('OctoFit regression coverage', () => {
  it('rejects invalid model values that service input could otherwise bypass', () => {
    const activity = new Activity({
      user: new mongoose.Types.ObjectId(),
      team: new mongoose.Types.ObjectId(),
      type: 'run',
      minutes: 0,
      points: -1,
      occurredAt: new Date(),
    });
    expect(activity.validateSync()).toBeDefined();

    const user = new User({ name: '   ', email: 'not-an-email', fitnessGoal: '   ' });
    expect(user.validateSync()).toBeDefined();

    const workout = new Workout({
      title: 'Intervals',
      focus: 'endurance',
      minutes: 0,
      difficulty: 'moderate',
    });
    expect(workout.validateSync()).toBeDefined();
  });

  it('rejects negative activity minutes and malformed JSON', async () => {
    const team = await Team.create({ name: 'Octocats', mascot: 'Mona', members: [] });
    const user = await User.create({
      name: 'Mona',
      email: 'mona@example.com',
      team: team._id,
      fitnessGoal: 'endurance',
    });
    await Team.updateOne({ _id: team._id }, { $addToSet: { members: user._id } });

    const negative = await request(app).post('/api/activities').send({
      userId: user._id.toString(),
      teamId: team._id.toString(),
      type: 'run',
      minutes: -5,
    });
    expect(negative.status).toBe(400);

    const malformed = await request(app)
      .post('/api/activities')
      .set('content-type', 'application/json')
      .send('{"minutes":');
    expect(malformed.status).toBe(400);
  });

  it('rejects an activity for a user outside the selected team', async () => {
    const firstTeam = await Team.create({ name: 'Octocats', mascot: 'Mona', members: [] });
    const otherTeam = await Team.create({ name: 'Robocats', mascot: 'Hubot', members: [] });
    const user = await User.create({
      name: 'Mona',
      email: 'mona@example.com',
      team: firstTeam._id,
      fitnessGoal: 'endurance',
    });
    await Team.updateOne({ _id: firstTeam._id }, { $addToSet: { members: user._id } });

    const mismatched = await request(app).post('/api/activities').send({
      userId: user._id.toString(),
      teamId: otherTeam._id.toString(),
      type: 'run',
      minutes: 30,
    });
    expect(mismatched.status).toBe(400);
  });

  it('moves a member out of its previous team', async () => {
    const member = await User.create({
      name: 'Mona',
      email: 'mona@example.com',
      fitnessGoal: 'endurance',
    });
    const previousTeam = await Team.create({
      name: 'Previous team',
      mascot: 'Mona',
      members: [member._id],
    });
    await User.updateOne({ _id: member._id }, { $set: { team: previousTeam._id } });

    const created = await request(app).post('/api/teams').send({
      name: 'Octocats',
      mascot: 'Mona',
      members: [member._id.toString()],
    });
    expect(created.status).toBe(201);

    const moved = await User.findById(member._id).lean();
    const retainedPreviousTeam = await Team.findById(previousTeam._id).lean();
    expect(moved?.team?.toString()).toBe(created.body.team._id);
    expect(retainedPreviousTeam?.members.map((id) => id.toString()))
      .not.toContain(member._id.toString());
  });
});
