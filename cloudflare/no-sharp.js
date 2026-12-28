// Stands in for sharp in the Workers bundle: sharp is a native module and cannot load
// there. Both callers catch this and go on without it: the WhatsApp status image is
// served as SVG, and a statement photo goes to the model at its own size.
export default function sharp() {
  throw new Error('sharp is not available on Cloudflare Workers');
}
