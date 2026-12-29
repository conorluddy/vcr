// Drops a ball on each baked shape and reports where it comes to rest. Usage: node drop.mjs PARTS.json REST.json
import { readFileSync, writeFileSync } from "node:fs";
import RAPIER from "@dimforge/rapier3d-compat";

const TIMESTEP = 1 / 120;
const STEPS = 720;
const FLOOR = -1;

await RAPIER.init();

function drop(colliders, radius, [x, y, z]) {
  const world = new RAPIER.World({ x: 0, y: 0, z: -9.81 });
  world.timestep = TIMESTEP;
  const ground = RAPIER.ColliderDesc.cuboid(5, 5, 0.1).setTranslation(0, 0, FLOOR - 0.1);
  world.createCollider(ground);
  for (const [index, collider] of colliders.entries()) {
    const description = collider.faces
      ? RAPIER.ColliderDesc.trimesh(new Float32Array(collider.vertices.flat()), new Uint32Array(collider.faces.flat()))
      : RAPIER.ColliderDesc.convexHull(new Float32Array(collider.vertices.flat()));
    if (!description) throw new Error(`collider ${index} was refused`);
    world.createCollider(description.setRestitution(0));
  }
  const body = world.createRigidBody(
    RAPIER.RigidBodyDesc.dynamic().setTranslation(x, y, z).setLinearDamping(0.2).setAngularDamping(0.5).setCcdEnabled(true),
  );
  world.createCollider(RAPIER.ColliderDesc.ball(radius).setRestitution(0), body);
  for (let step = 0; step < STEPS; step += 1) world.step();
  const position = body.translation();
  const velocity = body.linvel();
  world.free();
  return { x: position.x, y: position.y, z: position.z, speed: Math.hypot(velocity.x, velocity.y, velocity.z) };
}

const { drops } = JSON.parse(readFileSync(process.argv[2], "utf8"));
const rest = drops.map(({ name, radius, starts, colliders }) => ({
  name,
  ...Object.fromEntries(Object.entries(colliders).map(([kind, list]) => [kind, starts.map((start) => drop(list, radius, start))])),
}));
writeFileSync(process.argv[3], `${JSON.stringify({ rapier: RAPIER.version(), rest }, null, 2)}\n`);
