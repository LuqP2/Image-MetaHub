import { describe, expect, it } from 'vitest';
import * as THREE from 'three';
import { captureModel3DCamera, applyModel3DCamera, frameModel3D, sameModel3DCamera, relativeModel3DCamera } from '../services/model3DCamera';
function runtime(size: number, offset: number) {
  const model = new THREE.Mesh(new THREE.BoxGeometry(size,size,size)); model.position.x = offset; model.updateMatrixWorld(true);
  const perspective = new THREE.PerspectiveCamera(35,1,.001,10000);
  const orthographic = new THREE.OrthographicCamera(-1,1,1,-1,.001,10000);
  const controls = () => ({ target: new THREE.Vector3(), update() {}, dispose() {} });
  return { THREE, model, perspective, orthographic, activeCamera: perspective as THREE.PerspectiveCamera | THREE.OrthographicCamera, controls: controls() as any, createControls: controls as any };
}
describe('normalized 3D comparison cameras', () => {
  it.each(['perspective', 'orthographic'] as const)('preserves orientation, pan and framing across model scale/center in %s', projection => {
    const a = runtime(1,2), b = runtime(100,1000);
    const pose = { projection, position: [3,2,4] as [number,number,number], target: [.2,.3,0] as [number,number,number], up: [0,1,0] as [number,number,number], zoom: 1.5, fov: 40 };
    applyModel3DCamera(a, pose); applyModel3DCamera(b, captureModel3DCamera(a));
    expect(sameModel3DCamera(captureModel3DCamera(b), pose)).toBe(true);
    expect(a.activeCamera.position.distanceTo(a.controls.target)).toBeCloseTo(b.activeCamera.position.distanceTo(b.controls.target) / 100);
    a.model.geometry.dispose(); b.model.geometry.dispose();
  });
});

it('preserves an independently aligned follower when orbit, pan and zoom are linked', () => {
  const before = { projection: 'perspective' as const, position: [0,0,4] as [number,number,number], target: [0,0,0] as [number,number,number], up: [0,1,0] as [number,number,number], zoom: 1, fov: 35 };
  const follower = { ...before, position: [4,0,0] as [number,number,number] };
  const turned = relativeModel3DCamera(before, { ...before, position: [4,0,0] }, follower);
  expect(turned.position[0]).toBeCloseTo(0);
  expect(turned.position[2]).toBeCloseTo(-4);
  const panned = relativeModel3DCamera(before, { ...before, position: [1,0,4], target: [1,0,0], zoom: 2 }, follower);
  expect(panned.target[2]).toBeCloseTo(-1);
  expect(panned.zoom).toBe(2);
});

it.each([0.45, 2.1])('fits an off-center model in both projections at aspect %s', aspect => {
  const box = new THREE.Box3(new THREE.Vector3(14, -12, 3), new THREE.Vector3(28, 15, 17));
  const target = new THREE.Vector3(4, 5, 6);
  const expectedDirection = new THREE.Vector3(-1, 1, 2).normalize();
  const center = box.getCenter(new THREE.Vector3());
  for (const camera of [
    new THREE.PerspectiveCamera(32, aspect),
    new THREE.OrthographicCamera(-aspect, aspect, 1, -1),
  ]) {
    camera.position.copy(target).add(expectedDirection);
    frameModel3D(camera, box, target);
    expect(camera.position.clone().sub(center).normalize().distanceTo(expectedDirection)).toBeLessThan(1e-6);
    camera.updateMatrixWorld();
    for (const x of [box.min.x, box.max.x]) for (const y of [box.min.y, box.max.y]) for (const z of [box.min.z, box.max.z]) {
      const point = new THREE.Vector3(x, y, z).project(camera);
      expect(Math.max(Math.abs(point.x), Math.abs(point.y), Math.abs(point.z))).toBeLessThan(1);
    }
    frameModel3D(camera, box, center, true);
    const resetDirection = new THREE.Vector3(1.7, 1.25, 1.7).normalize();
    expect(camera.position.clone().sub(center).normalize().distanceTo(resetDirection)).toBeLessThan(1e-6);
  }
});
