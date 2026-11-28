'use strict';
// Cloudflare Worker Shim for heavy native Face API dependencies
module.exports = {
  decode: () => ({ data: new Uint8Array(), width: 0, height: 0 }),
  setWasmPaths: () => {},
  setBackend: async () => {},
  ready: async () => {},
  nets: {
    ssdMobilenetv1: { loadFromDisk: async () => {} },
    faceLandmark68Net: { loadFromDisk: async () => {} },
    faceRecognitionNet: { loadFromDisk: async () => {} }
  }
};
