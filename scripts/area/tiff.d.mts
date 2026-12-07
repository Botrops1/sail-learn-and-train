export function readTiffFloat32(input: ArrayBuffer | Uint8Array): {
  width: number;
  height: number;
  values: Float32Array;
};
