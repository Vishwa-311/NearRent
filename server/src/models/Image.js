import mongoose from 'mongoose';

// Uploaded photos are stored in MongoDB itself (resized WebP, ~100-200 KB each)
// instead of on disk: free hosts like Render wipe the disk on every deploy, and
// this avoids needing a separate image service. Served by GET /api/images/:id.
const imageSchema = new mongoose.Schema(
  {
    owner: { type: mongoose.Schema.Types.ObjectId, ref: 'User', required: true, index: true },
    data: { type: Buffer, required: true, select: false }, // the bytes; only loaded when serving
    contentType: { type: String, required: true },
    size: { type: Number, required: true }, // bytes after processing
    width: Number,
    height: Number,
  },
  { timestamps: true }
);

export const Image = mongoose.model('Image', imageSchema);
