import { Alert, Platform } from 'react-native';

/**
 * Alert que funciona também na web. No react-native-web, Alert.alert() não faz nada
 * (é uma função vazia), então nenhuma mensagem aparecia para o usuário no site.
 */
export function showAlert(title: string, message?: string): void {
  if (Platform.OS === 'web') {
    if (typeof window !== 'undefined' && typeof window.alert === 'function') {
      window.alert(message ? `${title}\n\n${message}` : title);
    }
    return;
  }
  Alert.alert(title, message);
}
