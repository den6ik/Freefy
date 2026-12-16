import AsyncStorage from '@react-native-async-storage/async-storage';
import { configureYandex } from './providers/index.ts';

const YANDEX_TOKEN_KEY = 'freefy.yandexToken';

/** Токен нужен провайдеру до первого запроса, поэтому читаем его на старте. */
export async function loadYandexToken(): Promise<string | null> {
  const token = await AsyncStorage.getItem(YANDEX_TOKEN_KEY);
  configureYandex(token);
  return token;
}

export async function saveYandexToken(token: string): Promise<void> {
  const value = token.trim();
  if (value) {
    await AsyncStorage.setItem(YANDEX_TOKEN_KEY, value);
  } else {
    await AsyncStorage.removeItem(YANDEX_TOKEN_KEY);
  }
  configureYandex(value || null);
}
