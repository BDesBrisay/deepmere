import { RECIPES } from './texgen.js';

self.onmessage = (e) => {
  const { name, size } = e.data;
  const set = RECIPES[name](size);
  const transfer = Object.values(set).map((t) => t.data.buffer);
  self.postMessage({ name, set }, transfer);
};
