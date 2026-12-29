// Planar reflection: the world drawn again from below a plane, for the wet road and for the sea.
import * as THREE from 'three';
const n = new THREE.Vector3(), p = new THREE.Vector3(), cw = new THREE.Vector3(), v = new THREE.Vector3(), l = new THREE.Vector3(), t = new THREE.Vector3(), R = new THREE.Matrix4(), plane = new THREE.Plane(), clip = new THREE.Vector4(), q = new THREE.Vector4();
export function makeMirror() {
  const rt = new THREE.WebGLRenderTarget(4, 4, { type: THREE.HalfFloatType, generateMipmaps: true, minFilter: THREE.LinearMipmapLinearFilter }), cam = new THREE.PerspectiveCamera(), matrix = new THREE.Matrix4();
  return {
    rt, matrix, size(w, h) { rt.setSize(Math.max(8, w), Math.max(8, h)); },
    // point and normal give the plane; hide lists what must not appear in it
    draw(renderer, scene, eye, point, normal, hide) {
      p.copy(point); n.copy(normal); cw.setFromMatrixPosition(eye.matrixWorld); v.subVectors(p, cw); if (v.dot(n) > 0) return false;
      v.reflect(n).negate().add(p); R.extractRotation(eye.matrixWorld); l.set(0, 0, -1).applyMatrix4(R).add(cw); t.subVectors(p, l).reflect(n).negate().add(p);
      cam.position.copy(v); cam.up.set(0, 1, 0).applyMatrix4(R).reflect(n); cam.lookAt(t); cam.near = eye.near; cam.far = eye.far; cam.updateMatrixWorld(); cam.projectionMatrix.copy(eye.projectionMatrix);
      matrix.set(.5, 0, 0, .5, 0, .5, 0, .5, 0, 0, .5, .5, 0, 0, 0, 1).multiply(cam.projectionMatrix).multiply(cam.matrixWorldInverse);
      // cut away everything below the plane
      plane.setFromNormalAndCoplanarPoint(n, p).applyMatrix4(cam.matrixWorldInverse); clip.set(plane.normal.x, plane.normal.y, plane.normal.z, plane.constant); const m = cam.projectionMatrix, e = m.elements;
      q.set((Math.sign(clip.x) + e[8]) / e[0], (Math.sign(clip.y) + e[9]) / e[5], -1, (1 + e[10]) / e[14]); clip.multiplyScalar(2 / clip.dot(q)); e[2] = clip.x; e[6] = clip.y; e[10] = clip.z + 1 - .002; e[14] = clip.w;
      cam.projectionMatrixInverse.copy(m).invert(); const was = hide.map(o => o.visible); hide.forEach(o => o.visible = false); renderer.setRenderTarget(rt); renderer.render(scene, cam); hide.forEach((o, i) => o.visible = was[i]); return true;
    }
  };
}
