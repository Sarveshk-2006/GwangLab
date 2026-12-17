declare module 'jpeg-js' {
  export interface RawImageData<T> {
    width: number;
    height: number;
    data: T;
  }
  export function decode(
    jpegData: Uint8Array | ArrayBuffer,
    opts?: { useTArray?: boolean; colorTransform?: boolean; formatAsRGBA?: boolean }
  ): RawImageData<Uint8Array>;
  export function encode(
    rawImageData: { width: number; height: number; data: Uint8Array | Buffer },
    quality?: number
  ): { width: number; height: number; data: Uint8Array };
}
