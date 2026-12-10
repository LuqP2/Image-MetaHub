import { Matrix4, Quaternion, Vector3 } from 'three';
import type * as Three from 'three';
import type { OrbitControls } from 'three/examples/jsm/controls/OrbitControls.js';
export interface Model3DCameraState {
  projection: 'perspective' | 'orthographic';
  position: [number, number, number];
  target: [number, number, number];
  up: [number, number, number];
  zoom: number;
  fov: number;
}
interface CameraRuntime {
  THREE: typeof Three; model: Three.Object3D;
  activeCamera: Three.PerspectiveCamera | Three.OrthographicCamera;
  perspective: Three.PerspectiveCamera; orthographic: Three.OrthographicCamera;
  controls: OrbitControls; createControls: (camera: Three.Camera) => OrbitControls;
}

export function frameModel3D(
  camera: Three.PerspectiveCamera | Three.OrthographicCamera,
  box: Three.Box3,
  target: Three.Vector3,
  reset = false,
): void {
  if (box.isEmpty()) return;
  const center = box.getCenter(new Vector3());
  const half = box.getSize(new Vector3()).multiplyScalar(0.5);
  const back = camera.position.clone().sub(target);
  if (reset || back.lengthSq() < Number.EPSILON) back.set(1.7, 1.25, 1.7);
  if (reset) camera.up.set(0, 1, 0);
  back.normalize();
  const axes = new Matrix4().lookAt(back, new Vector3(), camera.up);
  const right = new Vector3().setFromMatrixColumn(axes, 0);
  const up = new Vector3().setFromMatrixColumn(axes, 1);
  const perspective = 'fov' in camera;
  const margin = 1.1;
  const tanY = perspective ? Math.tan(camera.fov * Math.PI / 360) : 1;
  const tanX = perspective ? tanY * camera.aspect : 1;
  let distance = 0;
  let extentX = 0;
  let extentY = 0;
  const corner = new Vector3();
  const depth = Math.abs(back.x) * half.x + Math.abs(back.y) * half.y + Math.abs(back.z) * half.z;
  for (const x of [-half.x, half.x]) {
    for (const y of [-half.y, half.y]) {
      for (const z of [-half.z, half.z]) {
        corner.set(x, y, z);
        const horizontal = Math.abs(corner.dot(right)) * margin;
        const vertical = Math.abs(corner.dot(up)) * margin;
        extentX = Math.max(extentX, horizontal);
        extentY = Math.max(extentY, vertical);
        distance = Math.max(distance, corner.dot(back) + Math.max(horizontal / tanX, vertical / tanY));
      }
    }
  }
  const padding = Math.max(half.length() * 0.01, 0.001);
  if (perspective) {
    camera.zoom = 1;
  } else {
    camera.zoom = 1 / Math.max(padding, extentX * 2 / (camera.right - camera.left),
      extentY * 2 / (camera.top - camera.bottom));
  }
  distance = Math.max(depth + padding * 2, distance);
  camera.position.copy(center).addScaledVector(back, distance);
  camera.near = padding / 100;
  camera.far = distance + Math.max(half.length(), padding) * 1000;
  camera.lookAt(center);
  camera.updateProjectionMatrix();
}

function bounds(runtime: CameraRuntime) {
  const sphere = new runtime.THREE.Box3().setFromObject(runtime.model).getBoundingSphere(new runtime.THREE.Sphere());
  return { center: sphere.center, radius: Math.max(sphere.radius, .01) };
}
export function captureModel3DCamera(runtime: CameraRuntime): Model3DCameraState {
  const { center, radius } = bounds(runtime);
  const orthographic = runtime.activeCamera === runtime.orthographic;
  return { projection: orthographic ? 'orthographic' : 'perspective', position: runtime.activeCamera.position.clone().sub(center).divideScalar(radius).toArray() as [number,number,number], target: runtime.controls.target.clone().sub(center).divideScalar(radius).toArray() as [number,number,number], up: runtime.activeCamera.up.toArray() as [number,number,number], zoom: runtime.activeCamera.zoom * (orthographic ? radius : 1), fov: runtime.perspective.fov };
}
export function applyModel3DCamera(runtime: CameraRuntime, state: Model3DCameraState) {
  const { center, radius } = bounds(runtime);
  const camera = state.projection === 'orthographic' ? runtime.orthographic : runtime.perspective;
  const target = new runtime.THREE.Vector3(...state.target).multiplyScalar(radius).add(center);
  if (runtime.activeCamera !== camera) { runtime.controls.dispose(); runtime.activeCamera = camera; runtime.controls = runtime.createControls(camera); }
  camera.position.fromArray(state.position).multiplyScalar(radius).add(center);
  camera.up.fromArray(state.up);
  camera.zoom = state.zoom / (state.projection === 'orthographic' ? radius : 1);
  runtime.perspective.fov = state.fov;
  runtime.perspective.updateProjectionMatrix(); camera.updateProjectionMatrix();
  runtime.controls.target.copy(target); runtime.controls.update();
}
export function sameModel3DCamera(a: Model3DCameraState | undefined, b: Model3DCameraState): boolean {
  return !!a && a.projection === b.projection && Math.abs(a.zoom-b.zoom) < 1e-5 && Math.abs(a.fov-b.fov) < 1e-5 && [...a.position,...a.target,...a.up].every((value,index) => Math.abs(value-[...b.position,...b.target,...b.up][index]) < 1e-5);
}

/** Apply the leader's orbit/pan/zoom delta in each follower's own camera frame. */
export function relativeModel3DCamera(previous: Model3DCameraState, next: Model3DCameraState, follower: Model3DCameraState): Model3DCameraState {
  if (sameModel3DCamera(previous, follower)) return { ...next };
  const vector = (values: [number, number, number]) => new Vector3(...values);
  const orientation = (camera: Model3DCameraState) => new Quaternion().setFromRotationMatrix(new Matrix4().lookAt(vector(camera.position), vector(camera.target), vector(camera.up)));
  const before = orientation(previous), after = orientation(next), own = orientation(follower);
  const rotation = own.clone().multiply(before.clone().invert().multiply(after));
  const distance = Math.max(1e-6, vector(previous.position).distanceTo(vector(previous.target)));
  const ratio = vector(next.position).distanceTo(vector(next.target)) / distance;
  const ownDistance = vector(follower.position).distanceTo(vector(follower.target));
  const pan = vector(next.target).sub(vector(previous.target)).applyQuaternion(before.clone().invert()).applyQuaternion(own).multiplyScalar(ownDistance / distance);
  const target = vector(follower.target).add(pan);
  const position = new Vector3(0, 0, ownDistance * ratio).applyQuaternion(rotation).add(target);
  const up = vector(follower.up).applyQuaternion(rotation.clone().multiply(own.clone().invert())).normalize();
  return { projection: next.projection, position: position.toArray() as [number, number, number], target: target.toArray() as [number, number, number], up: up.toArray() as [number, number, number], zoom: follower.zoom * next.zoom / Math.max(previous.zoom, 1e-6), fov: next.fov };
}
