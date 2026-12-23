import {
  type INestApplication,
  StandardSchemaValidationPipe,
} from '@nestjs/common';
import { Test } from '@nestjs/testing';
import request from 'supertest';
import { AppModule } from '../src/app.module.js';
import { ensureDataDirs } from '../src/config.js';

/** Walks through the app the way two friends would use it, against a real (temporary) database. */
describe('Load API', () => {
  let app: INestApplication;
  let http: ReturnType<typeof request>;
  let alice = { token: '', id: 0 };
  let bob = { token: '', id: 0 };
  let bench = 0;
  let pullUp = 0;

  const as = (who: { token: string }) => ({
    get: (url: string) =>
      http.get(url).set('Authorization', `Bearer ${who.token}`),
    post: (url: string, body?: object) =>
      http.post(url).set('Authorization', `Bearer ${who.token}`).send(body),
    put: (url: string, body?: object) =>
      http.put(url).set('Authorization', `Bearer ${who.token}`).send(body),
    patch: (url: string, body?: object) =>
      http.patch(url).set('Authorization', `Bearer ${who.token}`).send(body),
    delete: (url: string) =>
      http.delete(url).set('Authorization', `Bearer ${who.token}`),
  });

  const DAY = 86_400_000;
  const T0 = Date.UTC(2026, 0, 5, 18);
  const workout = (
    startedAt: number,
    weightKg: number,
    extra: object = {},
  ) => ({
    title: 'Push day',
    startedAt,
    endedAt: startedAt + 3_600_000,
    exercises: [
      {
        exerciseId: bench,
        sets: [
          { type: 'warmup', weightKg: 40, reps: 10 },
          { weightKg, reps: 5 },
          { weightKg: weightKg - 10, reps: 8 },
        ],
      },
    ],
    ...extra,
  });

  beforeAll(async () => {
    ensureDataDirs();
    const moduleRef = await Test.createTestingModule({
      imports: [AppModule],
    }).compile();
    app = moduleRef.createNestApplication();
    app.setGlobalPrefix('api');
    app.useGlobalPipes(new StandardSchemaValidationPipe());
    await app.init();
    http = request(app.getHttpServer());
  });

  afterAll(async () => {
    await app.close();
  });

  it('refuses anything without a login', async () => {
    await http.get('/api/feed').expect(401);
    await http.get('/api/exercises').expect(401);
  });

  it('lets the first person set up the server and become its admin', async () => {
    expect((await http.get('/api/auth/status').expect(200)).body).toEqual({
      needsSetup: true,
    });
    const res = await http
      .post('/api/auth/register')
      .send({ username: 'Alice', password: 'correct horse', name: 'Alice' })
      .expect(201);
    expect(res.body.user).toMatchObject({ username: 'alice', isAdmin: true });
    expect(res.body.user.passwordHash).toBeUndefined();
    alice = { token: res.body.token, id: res.body.user.id };
    expect((await http.get('/api/auth/status')).body).toEqual({
      needsSetup: false,
    });
  });

  it('needs the invite code for everyone after that', async () => {
    const signup = { username: 'bob', password: 'battery staple', name: 'Bob' };
    await http.post('/api/auth/register').send(signup).expect(403);
    await http
      .post('/api/auth/register')
      .send({ ...signup, inviteCode: 'nope' })
      .expect(403);
    await as({ token: 'garbage' }).get('/api/admin/invite').expect(401);
    const { code } = (await as(alice).get('/api/admin/invite').expect(200))
      .body;
    const res = await http
      .post('/api/auth/register')
      .send({ ...signup, inviteCode: code })
      .expect(201);
    expect(res.body.user.isAdmin).toBe(false);
    bob = { token: res.body.token, id: res.body.user.id };
    await as(bob).get('/api/admin/invite').expect(403);
    await http
      .post('/api/auth/register')
      .send({ ...signup, inviteCode: code })
      .expect(409);
  });

  it('logs in, and rejects wrong passwords and bad input', async () => {
    await http
      .post('/api/auth/login')
      .send({ username: 'alice', password: 'wrong' })
      .expect(401);
    await http
      .post('/api/auth/login')
      .send({ username: 'nobody', password: 'wrong' })
      .expect(401);
    await http
      .post('/api/auth/login')
      .send({ username: 'ALICE', password: 'correct horse' })
      .expect(200);
    await http
      .post('/api/auth/register')
      .send({ username: 'x', password: 'short', name: '' })
      .expect(400);
  });

  it('has the built-in exercise library and custom exercises', async () => {
    const list = (await as(alice).get('/api/exercises').expect(200)).body;
    expect(list.length).toBeGreaterThan(300);
    bench = list.find((e: any) => e.name === 'Bench Press (Barbell)').id;
    pullUp = list.find((e: any) => e.name === 'Pull Up').id;
    expect(bench).toBeGreaterThan(0);
    expect(pullUp).toBeGreaterThan(0);

    const custom = (
      await as(alice)
        .post('/api/exercises', {
          name: 'Garage Sled Drag',
          type: 'weight_distance',
          equipment: 'other',
        })
        .expect(201)
    ).body;
    expect(custom.custom).toBe(true);
    await as(bob)
      .put(`/api/exercises/${custom.id}`, { name: 'Mine now' })
      .expect(403);
    await as(alice)
      .put(`/api/exercises/${bench}`, { name: 'Renamed' })
      .expect(403);
    expect(
      (await as(bob).get('/api/exercises')).body.some(
        (e: any) => e.id === custom.id,
      ),
    ).toBe(false);
    // Bob cannot log somebody else's custom exercise.
    await as(bob)
      .post('/api/workouts', {
        title: 'x',
        startedAt: T0,
        endedAt: T0 + 1,
        exercises: [{ exerciseId: custom.id, sets: [] }],
      })
      .expect(400);
    await as(alice).delete(`/api/exercises/${custom.id}`).expect(204);
  });

  it('saves workouts, totals them and awards personal records', async () => {
    const first = (
      await as(alice).post('/api/workouts', workout(T0, 100)).expect(201)
    ).body;
    expect(first).toMatchObject({
      setCount: 3,
      reps: 13,
      volumeKg: 100 * 5 + 90 * 8,
      prCount: 0,
    });
    expect(first.exercises[0].name).toBe('Bench Press (Barbell)');

    const second = (
      await as(alice)
        .post('/api/workouts', workout(T0 + 2 * DAY, 105))
        .expect(201)
    ).body;
    expect(second.exercises[0].sets[1].prs).toEqual(['weight', '1rm']);
    expect(second.exercises[0].sets[2].prs).toEqual(['volume']);
    expect(second.prCount).toBe(3);

    // The same workout sent twice (a retry on bad signal) is stored once.
    const a = await as(alice)
      .post(
        '/api/workouts',
        workout(T0 + 3 * DAY, 60, { clientId: 'retry-abc-123' }),
      )
      .expect(201);
    const b = await as(alice)
      .post(
        '/api/workouts',
        workout(T0 + 3 * DAY, 60, { clientId: 'retry-abc-123' }),
      )
      .expect(201);
    expect(b.body.id).toBe(a.body.id);

    await as(alice)
      .post('/api/workouts', {
        title: '',
        startedAt: T0,
        endedAt: T0,
        exercises: [],
      })
      .expect(400);
    await as(alice)
      .post('/api/workouts', workout(T0, 100, { endedAt: T0 - 5 }))
      .expect(400);
  });

  it('re-awards records when history changes', async () => {
    const mine = (await as(alice).get('/api/workouts').expect(200)).body.items;
    const second = mine.find((w: any) => w.startedAt === T0 + 2 * DAY);
    // A heavier workout logged for an earlier date takes the record away from the later one.
    const earlier = (
      await as(alice)
        .post('/api/workouts', workout(T0 + DAY, 120))
        .expect(201)
    ).body;
    expect(earlier.prCount).toBe(3);
    expect(
      (await as(alice).get(`/api/workouts/${second.id}`)).body.prCount,
    ).toBe(0);
    // Editing it down gives the record back.
    const edited = (
      await as(alice)
        .put(`/api/workouts/${earlier.id}`, workout(T0 + DAY, 90))
        .expect(200)
    ).body;
    expect(edited.prCount).toBe(0);
    expect(
      (await as(alice).get(`/api/workouts/${second.id}`)).body.prCount,
    ).toBe(3);
    await as(bob)
      .put(`/api/workouts/${earlier.id}`, workout(T0 + DAY, 90))
      .expect(403);
    await as(bob).delete(`/api/workouts/${earlier.id}`).expect(403);
    await as(alice).delete(`/api/workouts/${earlier.id}`).expect(204);
    await as(alice).get(`/api/workouts/${earlier.id}`).expect(404);
  });

  it('remembers what was done last time and tracks progress per exercise', async () => {
    const previous = (
      await as(alice)
        .get(`/api/workouts/previous?exerciseIds=${bench},${pullUp}`)
        .expect(200)
    ).body;
    expect(previous[bench].sets).toHaveLength(3);
    expect(previous[bench].sets[1]).toMatchObject({ weightKg: 60, reps: 5 });
    expect(previous[pullUp]).toBeUndefined();

    const stats = (
      await as(alice).get(`/api/exercises/${bench}/stats`).expect(200)
    ).body;
    expect(stats.series).toHaveLength(3);
    expect(stats.records.weight.value).toBe(105);
    expect(stats.records.setVolume.value).toBe(95 * 8);
    expect(stats.bestByReps.find((b: any) => b.reps === 5).weightKg).toBe(105);
    expect(stats.history[0].sets).toHaveLength(3);
  });

  it('builds routines, folders, copies and sharing', async () => {
    const folder = (
      await as(alice).post('/api/routines/folders', { name: 'PPL' }).expect(201)
    ).body;
    const routine = (
      await as(alice)
        .post('/api/routines', {
          title: 'Push',
          folderId: folder.id,
          exercises: [
            {
              exerciseId: bench,
              restSec: 150,
              sets: [
                { weightKg: 100, reps: 5 },
                { weightKg: 100, reps: 5 },
              ],
            },
          ],
        })
        .expect(201)
    ).body;
    expect(routine.exercises[0]).toMatchObject({
      name: 'Bench Press (Barbell)',
      restSec: 150,
    });
    expect(routine.exercises[0].sets).toHaveLength(2);

    const updated = (
      await as(alice)
        .put(`/api/routines/${routine.id}`, {
          title: 'Push A',
          folderId: folder.id,
          exercises: [
            { exerciseId: bench, sets: [{ weightKg: 102.5, reps: 5 }] },
            { exerciseId: pullUp, sets: [{ reps: 8 }] },
          ],
        })
        .expect(200)
    ).body;
    expect(updated.title).toBe('Push A');
    expect(updated.exercises.map((e: any) => e.name)).toEqual([
      'Bench Press (Barbell)',
      'Pull Up',
    ]);

    const dup = (
      await as(alice).post(`/api/routines/${routine.id}/copy`).expect(201)
    ).body;
    expect(dup.title).toBe('Push A (copy)');

    // Bob opens the shared link and saves his own copy; he cannot change Alice's.
    expect(
      (await as(bob).get(`/api/routines/${routine.id}`).expect(200)).body.owner
        .username,
    ).toBe('alice');
    await as(bob)
      .put(`/api/routines/${routine.id}`, { title: 'Hacked', exercises: [] })
      .expect(403);
    const bobs = (
      await as(bob).post(`/api/routines/${routine.id}/copy`).expect(201)
    ).body;
    expect(bobs).toMatchObject({
      title: 'Push A',
      userId: bob.id,
      folderId: null,
    });

    await as(alice)
      .put('/api/routines/order', {
        folders: [folder.id],
        routines: [
          { id: dup.id, folderId: null },
          { id: routine.id, folderId: folder.id },
        ],
      })
      .expect(204);
    let all = (await as(alice).get('/api/routines').expect(200)).body;
    expect(all.routines.map((r: any) => r.id)).toEqual([dup.id, routine.id]);

    await as(alice).delete(`/api/routines/folders/${folder.id}`).expect(204);
    all = (await as(alice).get('/api/routines')).body;
    expect(all.folders).toHaveLength(0);
    expect(
      all.routines.find((r: any) => r.id === routine.id).folderId,
    ).toBeNull();
    await as(alice).delete(`/api/routines/${dup.id}`).expect(204);
  });

  it('shows friends in the feed, with likes, comments and notifications', async () => {
    expect(
      (await as(bob).get('/api/feed').expect(200)).body.items,
    ).toHaveLength(0);
    expect(
      (await as(bob).get('/api/discover').expect(200)).body.items,
    ).toHaveLength(3);

    expect(
      (await as(bob).post(`/api/users/${alice.id}/follow`).expect(200)).body
        .followStatus,
    ).toBe('accepted');
    const feed = (await as(bob).get('/api/feed')).body.items;
    expect(feed).toHaveLength(3);
    expect(feed[0].user.username).toBe('alice');

    const id = feed[0].id;
    await as(bob).post(`/api/workouts/${id}/like`).expect(204);
    await as(bob).post(`/api/workouts/${id}/like`).expect(204);
    const comment = (
      await as(bob)
        .post(`/api/workouts/${id}/comments`, { text: 'Strong!' })
        .expect(201)
    ).body;
    const seen = (await as(alice).get(`/api/workouts/${id}`)).body;
    expect(seen).toMatchObject({ likeCount: 1, liked: false, commentCount: 1 });
    expect((await as(bob).get(`/api/workouts/${id}`)).body.liked).toBe(true);
    expect(
      (await as(alice).get(`/api/workouts/${id}/likes`)).body[0].username,
    ).toBe('bob');
    expect(
      (await as(alice).get(`/api/workouts/${id}/comments`)).body[0].text,
    ).toBe('Strong!');

    expect((await as(alice).get('/api/notifications/summary')).body).toEqual({
      unread: 3,
      requests: 0,
    });
    const notes = (await as(alice).get('/api/notifications')).body;
    expect(notes.map((n: any) => n.type).sort()).toEqual([
      'comment',
      'follow',
      'like',
    ]);
    await as(alice).post('/api/notifications/read').expect(204);
    expect(
      (await as(alice).get('/api/notifications/summary')).body.unread,
    ).toBe(0);

    await as(bob).delete(`/api/workouts/${id}/like`).expect(204);
    expect((await as(alice).get(`/api/workouts/${id}`)).body.likeCount).toBe(0);
    await as(alice).delete(`/api/comments/${comment.id}`).expect(204); // the workout's owner may remove it

    const profile = (await as(bob).get(`/api/users/${alice.id}`).expect(200))
      .body;
    expect(profile).toMatchObject({
      workoutCount: 3,
      followerCount: 1,
      followStatus: 'accepted',
      canView: true,
    });
    expect(
      (await as(alice).get(`/api/users/${alice.id}/followers`)).body[0]
        .username,
    ).toBe('bob');
    expect(
      (await as(alice).get('/api/users?q=bo')).body.map((u: any) => u.username),
    ).toEqual(['bob']);
  });

  it('keeps private workouts and private profiles private', async () => {
    const secret = (
      await as(alice)
        .post(
          '/api/workouts',
          workout(T0 + 5 * DAY, 50, { visibility: 'private', title: 'Secret' }),
        )
        .expect(201)
    ).body;
    await as(bob).get(`/api/workouts/${secret.id}`).expect(404);
    await as(bob).post(`/api/workouts/${secret.id}/like`).expect(404);
    expect(
      (await as(bob).get('/api/feed')).body.items.some(
        (w: any) => w.id === secret.id,
      ),
    ).toBe(false);
    expect(
      (await as(bob).get(`/api/workouts?userId=${alice.id}`)).body.items.some(
        (w: any) => w.id === secret.id,
      ),
    ).toBe(false);
    expect(
      (await as(alice).get('/api/feed')).body.items.some(
        (w: any) => w.id === secret.id,
      ),
    ).toBe(true);
    expect(
      (await as(bob).get(`/api/stats/activity?userId=${alice.id}`)).body,
    ).toHaveLength(3);
    expect((await as(alice).get('/api/stats/activity')).body).toHaveLength(4);

    // Bob goes private: Alice has to ask, and sees nothing until he accepts.
    await as(bob).patch('/api/users/me', { isPrivate: true }).expect(200);
    const bobsWorkout = (
      await as(bob)
        .post('/api/workouts', workout(T0 + 6 * DAY, 70))
        .expect(201)
    ).body;
    await as(alice).get(`/api/workouts/${bobsWorkout.id}`).expect(404);
    expect((await as(alice).get('/api/discover')).body.items).toHaveLength(0);
    expect(
      (await as(alice).post(`/api/users/${bob.id}/follow`).expect(200)).body
        .followStatus,
    ).toBe('pending');
    expect((await as(alice).get(`/api/users/${bob.id}`)).body).toMatchObject({
      canView: false,
      followStatus: 'pending',
    });
    expect(
      (await as(alice).get(`/api/workouts?userId=${bob.id}`)).body.items,
    ).toHaveLength(0);
    expect(
      (await as(alice).get(`/api/exercises/${bench}/stats?userId=${bob.id}`))
        .body.series,
    ).toHaveLength(0);

    const requests = (await as(bob).get('/api/follow-requests').expect(200))
      .body;
    expect(requests).toHaveLength(1);
    await as(alice)
      .post(`/api/follow-requests/${requests[0].id}/accept`)
      .expect(404); // not hers to accept
    await as(bob)
      .post(`/api/follow-requests/${requests[0].id}/accept`)
      .expect(204);
    await as(alice).get(`/api/workouts/${bobsWorkout.id}`).expect(200);
    expect(
      (await as(alice).get('/api/feed')).body.items.some(
        (w: any) => w.id === bobsWorkout.id,
      ),
    ).toBe(true);
  });

  it('counts sets per muscle', async () => {
    const muscles = (await as(alice).get('/api/stats/muscles').expect(200))
      .body;
    expect(muscles.primary[0]).toEqual({ muscle: 'chest', sets: 8 }); // 4 workouts x 2 working sets
    expect(muscles.secondary.map((m: any) => m.muscle)).toContain('triceps');
  });

  it('stores measurements and photos', async () => {
    const png =
      'data:image/png;base64,iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mNkYPhfDwAChwGA60e6kgAAAABJRU5ErkJggg==';
    const { url } = (
      await as(alice).post('/api/uploads', { dataUrl: png }).expect(201)
    ).body;
    expect(url).toMatch(/^\/api\/uploads\/[a-f0-9]{32}\.png$/);
    const file = await http.get(url).expect(200);
    expect(file.headers['content-type']).toBe('image/png');
    await as(alice)
      .post('/api/uploads', { dataUrl: 'data:image/png;base64,PHNjcmlwdD4=' })
      .expect(400);
    await http.get('/api/uploads/..%2Fload.db').expect(400);

    const m = (
      await as(alice)
        .post('/api/measurements', {
          date: '2026-01-05',
          weightKg: 80.5,
          parts: { waist: 84 },
          photoUrl: url,
        })
        .expect(201)
    ).body;
    expect(m).toMatchObject({
      weightKg: 80.5,
      parts: { waist: 84 },
      photoUrl: url,
    });
    await as(bob)
      .put(`/api/measurements/${m.id}`, { date: '2026-01-05', weightKg: 1 })
      .expect(404);
    expect((await as(bob).get('/api/measurements')).body).toHaveLength(0);
    await as(alice)
      .post('/api/measurements', { date: '2026-01-05', parts: { tail: 3 } })
      .expect(400);
    await as(alice).delete(`/api/measurements/${m.id}`).expect(204);
  });

  it('imports history from another app and exports it again', async () => {
    const history = {
      workouts: [
        {
          title: 'Imported legs',
          startedAt: T0 - 30 * DAY,
          endedAt: T0 - 30 * DAY + 3_000_000,
          exercises: [
            { name: 'squat (barbell)', sets: [{ weightKg: 100, reps: 5 }] },
            { name: 'Cossack Hops', sets: [{ reps: 12 }] },
            { name: 'Triceps Push-down', sets: [{ weightKg: 30, reps: 12 }] },
          ],
        },
        {
          title: 'Imported legs',
          startedAt: T0 - 20 * DAY,
          endedAt: T0 - 20 * DAY + 3_000_000,
          exercises: [
            { name: 'Squat (Barbell)', sets: [{ weightKg: 110, reps: 5 }] },
          ],
        },
      ],
    };
    expect(
      (await as(bob).post('/api/transfer/import', history).expect(200)).body,
    ).toEqual({
      imported: 2,
      skipped: 0,
      exercisesCreated: 1,
    });
    // Importing the same file again adds nothing.
    expect(
      (await as(bob).post('/api/transfer/import', history).expect(200)).body,
    ).toMatchObject({ imported: 0, skipped: 2 });

    const exported = (await as(bob).get('/api/transfer/export').expect(200))
      .body;
    expect(exported).toHaveLength(3);
    expect(exported[0].exercises.map((e: any) => e.name)).toEqual([
      'Squat (Barbell)',
      'Cossack Hops',
      'Triceps Pushdown',
    ]);
    expect(exported[0].exercises[1].type).toBe('bodyweight_reps');
    expect(exported[1].prCount).toBe(3); // 110 beat the imported 100
  });

  it('lets people change their settings and password', async () => {
    const me = (
      await as(bob)
        .patch('/api/users/me', {
          weightUnit: 'kg',
          bio: 'Lifts things',
          defaultRestSec: 90,
        })
        .expect(200)
    ).body;
    expect(me).toMatchObject({
      weightUnit: 'kg',
      bio: 'Lifts things',
      defaultRestSec: 90,
    });
    await as(bob).patch('/api/users/me', { weightUnit: 'stone' }).expect(400);
    await as(bob).patch('/api/users/me', { isAdmin: true }).expect(200);
    expect((await as(bob).get('/api/auth/me')).body.isAdmin).toBe(false);

    await as(bob)
      .post('/api/auth/password', { current: 'wrong', next: 'new password 1' })
      .expect(403);
    const fresh = (
      await as(bob)
        .post('/api/auth/password', {
          current: 'battery staple',
          next: 'new password 1',
        })
        .expect(200)
    ).body;
    await as(bob).get('/api/auth/me').expect(401); // the old login stops working
    bob.token = fresh.token;
    await as(bob).get('/api/auth/me').expect(200);
  });

  it('gives the admin user management', async () => {
    const users = (await as(alice).get('/api/admin/users').expect(200)).body;
    expect(users.map((u: any) => [u.username, u.workouts])).toEqual([
      ['alice', 4],
      ['bob', 3],
    ]);
    await as(bob).get('/api/admin/users').expect(403);
    const { password } = (
      await as(alice)
        .post(`/api/admin/users/${bob.id}/reset-password`)
        .expect(200)
    ).body;
    await http
      .post('/api/auth/login')
      .send({ username: 'bob', password })
      .expect(200);
    await as(alice).delete(`/api/admin/users/${alice.id}`).expect(400);
    await as(alice).delete(`/api/admin/users/${bob.id}`).expect(204);
    expect((await as(alice).get('/api/users')).body).toHaveLength(1);
    // Everything Bob owned went with him.
    expect(
      (await as(alice).get(`/api/users/${alice.id}`)).body.followerCount,
    ).toBe(0);
  });
});
