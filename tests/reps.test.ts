import { describe, expect, it } from 'vitest';
import { jumpingJack } from '../src/exercises/jumpingJack';
import { pushUp } from '../src/exercises/pushUp';
import { jumpSquat, squat } from '../src/exercises/squat';
import { fromAngle, jackPose, Player, pushUpPose, squatPose } from './poses';

describe('push-ups', () => {
  const start = () => new Player(pushUp, pushUpPose, { elbow: 172, hip: 0 }).hold(600);
  const rep = (p: ReturnType<typeof start>, depth = 85) => p.to({ elbow: depth }, 700).to({ elbow: 172 }, 700);

  it('counts full reps', () => {
    const p = start();
    rep(rep(rep(p)));
    expect(p.last).toMatchObject({ reps: 3, rejected: 0 });
  });

  it('skips a shallow rep, then keeps counting from the same total', () => {
    const p = start();
    rep(p);
    rep(p, 124);
    expect(p.last).toMatchObject({ reps: 1, rejected: 1 });
    expect(p.rejections()[0]).toMatch(/lower/i);
    rep(p);
    expect(p.last).toMatchObject({ reps: 2, rejected: 1 });
  });

  it.each([['sagging', 0.09, /sagging/i], ['piked', -0.18, /too high/i]])('skips a rep with %s hips', (_, hip, cue) => {
    const p = start();
    p.to({ elbow: 85, hip }, 700).to({ elbow: 172, hip: 0 }, 700);
    expect(p.last).toMatchObject({ reps: 0, rejected: 1 });
    expect(p.rejections()[0]).toMatch(cue);
    rep(p);
    expect(p.last.reps).toBe(1);
  });

  it('skips reps that never lock out', () => {
    const p = start();
    p.to({ elbow: 85 }, 600).to({ elbow: 132 }, 500).to({ elbow: 85 }, 500).to({ elbow: 172 }, 700);
    expect(p.last).toMatchObject({ reps: 1, rejected: 1 });
    expect(p.rejections()[0]).toMatch(/straighten your arms/i);
  });

  it('ignores a single-frame glitch and small wobbles', () => {
    const p = start();
    p.to({ elbow: 85 }, 700).to({ hip: 0.1 }, 33).to({ hip: 0 }, 33).to({ elbow: 172 }, 700);
    p.to({ elbow: 148 }, 200).to({ elbow: 172 }, 200);
    expect(p.last).toMatchObject({ reps: 1, rejected: 0 });
  });

  it('does not count a rep it could not see', () => {
    const p = start();
    p.to({ elbow: 85 }, 700).lose(1000).to({ elbow: 172 }, 700).hold(600);
    expect(p.last.reps).toBe(0);
    rep(p);
    expect(p.last.reps).toBe(1);
  });

  it('does not track someone who is standing up', () => {
    const p = new Player(pushUp, squatPose, { thigh: 90 }).hold(1500);
    expect(p.last.active).toBe(false);
  });
});

describe('squats', () => {
  const start = () => new Player(squat, squatPose, { thigh: 90, lean: 5, heel: 0, air: 0 }).hold(600);
  const rep = (p: ReturnType<typeof start>, thigh = 5) =>
    p.to({ thigh, lean: 38 }, 900).to({ thigh: 90, lean: 5 }, 800);

  it('counts squats to parallel and skips shallow ones', () => {
    const p = start();
    rep(p); rep(p, 42); rep(p);
    expect(p.last).toMatchObject({ reps: 2, rejected: 1 });
    expect(p.rejections()[0]).toMatch(/deeper/i);
  });

  it('skips a rep with the chest dropped', () => {
    const p = start();
    p.to({ thigh: 5, lean: 78 }, 900).hold(200).to({ thigh: 90, lean: 5 }, 800);
    expect(p.last).toMatchObject({ reps: 0, rejected: 1 });
    expect(p.rejections()[0]).toMatch(/chest/i);
  });

  it('skips a rep with the heels lifted', () => {
    const p = start();
    p.to({ thigh: 5, lean: 38, heel: 55 }, 900).to({ thigh: 90, lean: 5, heel: 0 }, 800);
    expect(p.last).toMatchObject({ reps: 0, rejected: 1 });
    expect(p.rejections()[0]).toMatch(/heels/i);
  });
});

describe('jump squats', () => {
  const start = () => new Player(jumpSquat, squatPose, { thigh: 90, lean: 5, air: 0 }).hold(600);
  const down = (p: ReturnType<typeof start>, thigh = 5) => p.to({ thigh, lean: 38 }, 600);
  const jump = (p: ReturnType<typeof start>) =>
    p.to({ thigh: 88, lean: 5 }, 250).to({ air: 0.09 }, 200).to({ air: 0 }, 200);
  /** Knees give on landing, then straighten. */
  const absorb = (p: ReturnType<typeof start>) => p.to({ thigh: 45, lean: 20 }, 150).to({ thigh: 90, lean: 5 }, 250).hold(500);

  it('counts a squat that ends in a jump, without counting the landing', () => {
    const p = start();
    absorb(jump(down(p)));
    absorb(jump(down(p)));
    expect(p.last).toMatchObject({ reps: 2, rejected: 0 });
  });

  it('counts back-to-back reps that sink straight from the landing', () => {
    const p = start();
    for (let i = 0; i < 4; i++) jump(down(p));
    expect(p.last).toMatchObject({ reps: 4, rejected: 0 });
  });

  it('skips a squat with no jump', () => {
    const p = start();
    down(p).to({ thigh: 90, lean: 5 }, 500).hold(700);
    expect(p.last).toMatchObject({ reps: 0, rejected: 1 });
    expect(p.rejections()[0]).toMatch(/jump/i);
  });

  it('skips a jump from a shallow squat', () => {
    const p = start();
    absorb(jump(down(p, 44)));
    expect(p.last).toMatchObject({ reps: 0, rejected: 1 });
    expect(p.rejections()[0]).toMatch(/deeper/i);
  });
});

describe('jumping jacks', () => {
  const rest = { left: 12, right: 12, feet: 0.35, elbow: 175 };
  const start = () => new Player(jumpingJack, jackPose, rest).hold(600);
  const jack = (p: ReturnType<typeof start>, open: Partial<typeof rest> = {}) =>
    p.to({ left: 165, right: 165, feet: 1.3, ...open }, 350).to(rest, 350);

  it('counts quick full jacks', () => {
    const p = start();
    for (let i = 0; i < 5; i++) jack(p);
    expect(p.last).toMatchObject({ reps: 5, rejected: 0 });
  });

  it.each([
    ['arms stop at shoulder height', { left: 95, right: 95 }, /overhead/i],
    ['feet stay together', { feet: 0.4 }, /feet wider/i],
    ['one arm stays down', { right: 20 }, /both arms/i],
  ])('skips when %s, then resumes', (_, open, cue) => {
    const p = start();
    jack(p, open);
    expect(p.last).toMatchObject({ reps: 0, rejected: 1 });
    expect(p.rejections()[0]).toMatch(cue);
    jack(p);
    expect(p.last.reps).toBe(1);
  });

  it('skips when the feet never come back together', () => {
    const p = start();
    p.to({ left: 165, right: 165, feet: 1.3 }, 350).to({ left: 12, right: 12 }, 350);
    jack(p);
    expect(p.last).toMatchObject({ reps: 1, rejected: 1 });
  });
});

describe('camera placement', () => {
  it.each([-90, -60, -45, -30, 0, 30, 45, 60, 90])('counts the same from %i degrees off', (yaw) =>
    fromAngle(yaw, () => {
      const push = new Player(pushUp, pushUpPose, { elbow: 172 }).hold(600);
      push.to({ elbow: 85 }, 700).to({ elbow: 172 }, 700).to({ elbow: 124 }, 500).to({ elbow: 172 }, 500);
      expect(push.last).toMatchObject({ reps: 1, rejected: 1 });

      const sq = new Player(squat, squatPose, { thigh: 90, lean: 5 }).hold(600);
      sq.to({ thigh: 5, lean: 38 }, 900).to({ thigh: 90, lean: 5 }, 800);
      sq.to({ thigh: 44, lean: 25 }, 600).to({ thigh: 90, lean: 5 }, 600);
      expect(sq.last).toMatchObject({ reps: 1, rejected: 1 });

      const open = { arms: 165, feet: 1.3 };
      const jack = new Player(jumpingJack, jackPose, { arms: 12, feet: 0.35 }).hold(600);
      jack.to(open, 350).to({ arms: 12, feet: 0.35 }, 350).to({ arms: 165 }, 350).to({ arms: 12 }, 350);
      expect(jack.last).toMatchObject({ reps: 1, rejected: 1 });
    }));
});
