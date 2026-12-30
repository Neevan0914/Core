import { describe, expect, it } from 'vitest';
import { gluteBridge } from '../src/exercises/gluteBridge';
import { plank } from '../src/exercises/plank';
import { sidePlank } from '../src/exercises/sidePlank';
import { bridgePose, fromAngle, plankPose, Player, pushUpPose, sidePlankPose, squatPose } from './poses';

const plankPlayer = () => new Player(plank, plankPose, { hip: 0, knee: 0, reach: 0 });

describe('hold timer', () => {
  it('starts after a second of correct form and credits only time after that', () => {
    const p = plankPlayer().hold(6000);
    expect(p.last.ended).toBe(false);
    expect(p.last.heldMs).toBeGreaterThan(4800);
    expect(p.last.heldMs).toBeLessThan(5050);
  });

  it('stops for good when form breaks, without crediting the bad frames', () => {
    const p = plankPlayer().hold(4000);
    const before = p.last.heldMs;
    p.to({ hip: 0.1 }, 33).hold(900);
    expect(p.last.ended).toBe(true);
    expect(p.last.heldMs).toBeCloseTo(before, 0);
    expect(p.last.cue).toMatch(/sagging/i);
    p.to({ hip: 0 }, 33).hold(3000);
    expect(p.last.heldMs).toBeCloseTo(before, 0);
    expect(p.events.filter((e) => e.type === 'ended')).toHaveLength(1);
  });

  it('forgives a brief estimator glitch', () => {
    const p = plankPlayer().hold(2000).to({ hip: 0.1 }, 33).hold(100).to({ hip: 0 }, 33).hold(1000);
    expect(p.last.ended).toBe(false);
  });

  it('stops when the user leaves the frame or the camera stalls', () => {
    expect(plankPlayer().hold(3000).lose(1500).last.ended).toBe(true);
    const p = plankPlayer().hold(3000);
    const before = p.last.heldMs;
    p.stall(5000).hold(33);
    expect(p.last.ended).toBe(true);
    expect(p.last.heldMs).toBe(before);
  });
});

/** The cue shown for a pose held from the start, and whether the clock ran. */
function settle(player: Player<Record<string, number>>) {
  const { last } = player.hold(1500);
  return { running: last.active, cue: last.cue };
}
const pose = (exercise: typeof plank, make: () => ReturnType<typeof plankPose>) =>
  settle(new Player<Record<string, number>>(exercise, make, {}));

describe('plank form', () => {
  it('accepts forearm and straight-arm planks', () => {
    expect(pose(plank, () => plankPose()).running).toBe(true);
    expect(pose(plank, () => pushUpPose()).running).toBe(true);
  });
  it.each([
    ['sagging hips', { hip: 0.1 }, /sagging/i],
    ['piked hips', { hip: -0.16 }, /too high/i],
    ['bent knees', { knee: 0.1 }, /legs/i],
    ['elbows far ahead', { reach: 0.22 }, /shoulders over/i],
  ])('rejects %s', (_, o, cue) => {
    const r = pose(plank, () => plankPose(o));
    expect(r.running).toBe(false);
    expect(r.cue).toMatch(cue);
  });
  it('ends when the arms bend into a push-up', () => {
    const p = new Player(plank, pushUpPose, { elbow: 172 }).hold(3000);
    expect(p.last.active).toBe(true);
    p.to({ elbow: 90 }, 500).hold(700);
    expect(p.last).toMatchObject({ ended: true, cue: expect.stringMatching(/arms/i) });
  });
  it('rejects standing', () => expect(pose(plank, () => squatPose()).running).toBe(false));
});

describe('side plank form', () => {
  it('accepts a straight, stacked side plank', () => {
    expect(pose(sidePlank, () => sidePlankPose())).toMatchObject({ running: true });
  });
  it('rejects dropped hips', () => {
    expect(pose(sidePlank, () => sidePlankPose({ hip: 0.09 }))).toMatchObject({ running: false, cue: expect.stringMatching(/dropping/i) });
  });
  it('rejects a twisted torso and a regular plank', () => {
    expect(pose(sidePlank, () => sidePlankPose({ twist: true })).running).toBe(false);
    expect(pose(sidePlank, () => plankPose()).running).toBe(false);
  });
});

describe('glute bridge form', () => {
  it('accepts hips in line with shoulders and knees', () => {
    expect(pose(gluteBridge, () => bridgePose())).toMatchObject({ running: true });
  });
  it.each([
    ['low hips', { hip: 0.08 }, /lift your hips/i],
    ['an arched back', { hip: -0.09 }, /arch/i],
    ['feet too far away', { ankleX: 1.6 }, /closer/i],
  ])('rejects %s', (_, o, cue) => {
    const r = pose(gluteBridge, () => bridgePose(o));
    expect(r.running).toBe(false);
    expect(r.cue).toMatch(cue);
  });
  it('rejects a plank', () => expect(pose(gluteBridge, () => plankPose()).running).toBe(false));
});

describe('camera placement', () => {
  it.each([-60, -45, -30, 30, 45, 60])('judges holds the same from %i degrees off', (yaw) =>
    fromAngle(yaw, () => {
      expect(pose(plank, () => plankPose())).toMatchObject({ running: true });
      expect(pose(plank, () => plankPose({ hip: 0.11 })).running).toBe(false);
      expect(pose(gluteBridge, () => bridgePose())).toMatchObject({ running: true });
      expect(pose(gluteBridge, () => bridgePose({ hip: 0.1 })).running).toBe(false);
      expect(pose(sidePlank, () => sidePlankPose())).toMatchObject({ running: true });
      expect(pose(sidePlank, () => sidePlankPose({ hip: 0.1 })).running).toBe(false);
    }));
});
