import { StatusBar } from 'expo-status-bar';
import { GestureHandlerRootView } from 'react-native-gesture-handler';
import { SafeAreaProvider, SafeAreaView } from 'react-native-safe-area-context';
import { PlayerProvider } from './src/player/PlayerProvider.tsx';
import { LibraryProvider } from './src/state/library.tsx';
import { PrefsProvider } from './src/state/prefs.tsx';
import { Shell } from './src/ui/Shell.tsx';
import { styles } from './src/ui/components/Controls.tsx';

export default function App() {
  return (
    <GestureHandlerRootView style={styles.screen}>
      <SafeAreaProvider>
        <StatusBar style="light" />
        <SafeAreaView style={styles.screen}>
          <PrefsProvider>
            <LibraryProvider>
              <PlayerProvider>
                <Shell />
              </PlayerProvider>
            </LibraryProvider>
          </PrefsProvider>
        </SafeAreaView>
      </SafeAreaProvider>
    </GestureHandlerRootView>
  );
}
