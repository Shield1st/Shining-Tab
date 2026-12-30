import { del } from 'idb-keyval';

export const deleteImage = async (key: string): Promise<void> => {
  await del(key);
};
