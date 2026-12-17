import { getStore } from '@netlify/blobs';
import { createHandler } from '../../lib/netlify.js';

export default createHandler(() => getStore({ name: 'mawqi3i', consistency: 'strong' }), process.env);

// Files in public/ are served directly; everything else comes here.
export const config = { path: '/*', preferStatic: true };
