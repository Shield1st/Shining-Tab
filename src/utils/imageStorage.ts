import { get, set, del } from 'idb-keyval';

export const saveImage = async (key: string, file: Blob): Promise<void> => {
  await set(key, file);
};

export const getImage = async (key: string): Promise<Blob | undefined> => {
  return await get(key);
};

export const deleteImage = async (key: string): Promise<void> => {
  await del(key);
};
