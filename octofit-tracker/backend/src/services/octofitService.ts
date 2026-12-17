import { Activity, Team, User, Workout } from '../models/index.js';
import mongoose from 'mongoose';

export async function listActivities() {
  return Activity.find().lean();
}

export async function createActivity(input: unknown) {
  if (!input || typeof input !== 'object') {
    throw Object.assign(new Error('Invalid activity'), { status: 400 });
  }

  const { userId, teamId, type, minutes } = input as {
    userId?: unknown;
    teamId?: unknown;
    type?: unknown;
    minutes?: unknown;
  };

  if (
    typeof userId !== 'string'
    || typeof teamId !== 'string'
    || typeof type !== 'string'
    || type.trim().length === 0
    || typeof minutes !== 'number'
    || !Number.isFinite(minutes)
    || minutes <= 0
  ) {
    throw Object.assign(new Error('Invalid activity'), { status: 400 });
  }

  if (!mongoose.isObjectIdOrHexString(userId) || !mongoose.isObjectIdOrHexString(teamId)) {
    throw Object.assign(new Error('Invalid activity reference'), { status: 400 });
  }

  const [user, team] = await Promise.all([
    User.findById(userId).select('_id team').lean(),
    Team.findById(teamId).select('_id').lean(),
  ]);

  if (!user || !team) {
    throw Object.assign(new Error('Activity references a missing user or team'), { status: 404 });
  }
  if (!user.team || user.team.toString() !== team._id.toString()) {
    throw Object.assign(new Error('User is not a member of the selected team'), { status: 400 });
  }

  return Activity.create({
    user: user._id,
    team: team._id,
    type: type.trim(),
    minutes,
    points: minutes,
    occurredAt: new Date(),
  });
}

export async function listTeams() {
  return Team.find().lean();
}

export async function createTeam(input: unknown) {
  if (!input || typeof input !== 'object') {
    throw Object.assign(new Error('Invalid team'), { status: 400 });
  }

  const { name, mascot, members } = input as {
    name?: unknown;
    mascot?: unknown;
    members?: unknown;
  };

  if (typeof name !== 'string' || name.trim().length === 0) {
    throw Object.assign(new Error('Team name is required'), { status: 400 });
  }
  if (typeof mascot !== 'string' || mascot.trim().length === 0) {
    throw Object.assign(new Error('Team mascot is required'), { status: 400 });
  }
  if (members !== undefined && !Array.isArray(members)) {
    throw Object.assign(new Error('Team members must be an array'), { status: 400 });
  }

  const memberIds = (members as unknown[] | undefined) ?? [];
  if (memberIds.some((id) => typeof id !== 'string' || !mongoose.isObjectIdOrHexString(id))) {
    throw Object.assign(new Error('Invalid team member reference'), { status: 400 });
  }

  const uniqueMemberIds = [...new Set(memberIds as string[])];
  const existingMembers = await User.find({ _id: { $in: uniqueMemberIds } }).select('_id team').lean();
  if (existingMembers.length !== uniqueMemberIds.length) {
    throw Object.assign(new Error('Team references a missing member'), { status: 404 });
  }

  const team = await Team.create({
    name: name.trim(),
    mascot: mascot.trim(),
    members: existingMembers.map((member) => member._id),
  });

  try {
    await Team.updateMany(
      { _id: { $ne: team._id }, members: { $in: existingMembers.map((member) => member._id) } },
      { $pull: { members: { $in: existingMembers.map((member) => member._id) } } },
    );
    await User.updateMany(
      { _id: { $in: existingMembers.map((member) => member._id) } },
      { $set: { team: team._id } },
    );
  } catch (error) {
    await Team.updateMany(
      { members: { $in: existingMembers.map((member) => member._id) } },
      { $pull: { members: { $in: existingMembers.map((member) => member._id) } } },
    );
    await Team.deleteOne({ _id: team._id });
    for (const member of existingMembers) {
      if (member.team) {
        await Team.updateOne({ _id: member.team }, { $addToSet: { members: member._id } });
        await User.updateOne({ _id: member._id }, { $set: { team: member.team } });
      } else {
        await User.updateOne({ _id: member._id }, { $unset: { team: 1 } });
      }
    }
    throw error;
  }

  return team;
}

export async function getLeaderboard() {
  const totals = await Activity.aggregate([
    {
      $group: {
        _id: '$team',
        totalPoints: { $sum: '$points' },
      },
    },
    { $sort: { totalPoints: -1, _id: 1 } },
  ]);

  const teamIds = totals.map((entry) => entry._id);
  const teams = await Team.find({ _id: { $in: teamIds } }).lean();
  const teamsById = new Map(
    teams.map((team) => [team._id.toString(), team]),
  );

  return totals.flatMap((entry, index) => {
    const team = teamsById.get(entry._id.toString());
    if (!team) return [];
    return [{
      teamName: team.name,
      totalPoints: entry.totalPoints,
      rank: index + 1,
    }];
  });
}

export async function suggestWorkouts(userEmail: string) {
  if (typeof userEmail !== 'string' || userEmail.trim().length === 0) {
    throw Object.assign(new Error('User not found'), { status: 404 });
  }

  const user = await User.findOne({ email: userEmail.trim().toLowerCase() }).lean();
  if (!user) {
    throw Object.assign(new Error('User not found'), { status: 404 });
  }

  const recentActivities = await Activity.find({ user: user._id })
    .sort({ occurredAt: -1 })
    .limit(5)
    .lean();

  const activityFocuses: Record<string, string> = {
    run: 'endurance',
    cycle: 'endurance',
    walk: 'mobility',
    strength: 'strength',
  };
  const recentFocuses = recentActivities
    .map((activity) => activityFocuses[activity.type.toLowerCase()])
    .filter((focus): focus is string => Boolean(focus));
  const preferredFocus = recentFocuses[0] ?? user.fitnessGoal.toLowerCase();

  const workouts = await Workout.find().lean();
  const matching = workouts.filter((workout) =>
    workout.focus.toLowerCase() === preferredFocus
    || workout.focus.toLowerCase() === user.fitnessGoal.toLowerCase()
  );
  const remaining = workouts.filter((workout) => !matching.includes(workout));
  const ordered = [...matching, ...remaining];

  return ordered.map((workout) => {
    const recentActivity = recentActivities.find((activity) =>
      activityFocuses[activity.type.toLowerCase()] === workout.focus.toLowerCase()
    );
    const matchesGoal = workout.focus.toLowerCase() === user.fitnessGoal.toLowerCase();

    let reason: string;
    if (recentActivity) {
      reason = `This activity matches your recent ${recentActivity.type} activity.`;
    } else if (matchesGoal) {
      reason = `This workout matches your ${user.fitnessGoal} fitness goal.`;
    } else {
      reason = 'This workout provides a complementary activity for your training.';
    }

    return { ...workout, reason };
  });
}

export { User };
