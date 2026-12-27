/** The package has no types of its own. Only what the tests use. */
declare module 'gltf-validator' {
  export interface Report {
    issues: {
      numErrors: number;
      numWarnings: number;
      messages: { code: string; message: string; severity: number }[];
    };
    info: { totalTriangleCount: number; totalVertexCount: number };
  }
  export function validateBytes(data: Uint8Array): Promise<Report>;
}
