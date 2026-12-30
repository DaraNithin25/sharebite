import 'package:material_ui/material_ui.dart';

import 'auth/auth_gate.dart';
import 'firebase_bootstrap.dart';

Future<void> main() async {
  WidgetsFlutterBinding.ensureInitialized();
  final firebaseReady = await initializeShareBiteFirebase();
  runApp(ShareBiteApp(firebaseReady: firebaseReady));
}

class ShareBiteApp extends StatelessWidget {
  const ShareBiteApp({required this.firebaseReady, super.key});
  final bool firebaseReady;

  @override
  Widget build(BuildContext context) {
    const brandGreen = Color(0xFF176B4D);
    return MaterialApp(
      title: 'ShareBite',
      debugShowCheckedModeBanner: false,
      theme: ThemeData(
        colorScheme: ColorScheme.fromSeed(
          seedColor: brandGreen, brightness: Brightness.light),
        useMaterial3: true,
      ),
      home: firebaseReady ? const AuthGate() : const _FirebaseSetupScreen(),
    );
  }
}

class _FirebaseSetupScreen extends StatelessWidget {
  const _FirebaseSetupScreen();

  @override
  Widget build(BuildContext context) => Scaffold(
        body: SafeArea(
          child: Center(
            child: Padding(
              padding: const EdgeInsets.all(24),
              child: ConstrainedBox(
                constraints: const BoxConstraints(maxWidth: 480),
                child: Column(mainAxisSize: MainAxisSize.min, children: [
                  const Icon(Icons.volunteer_activism_outlined,
                      size: 64, color: Color(0xFF176B4D)),
                  const SizedBox(height: 20),
                  Text('ShareBite',
                      style: Theme.of(context).textTheme.headlineLarge),
                  const SizedBox(height: 12),
                  const Text(
                    'Firebase is not configured for this build. Add the '
                    'project configuration using the documented dart-defines '
                    'and restart the app. No account data has been created.',
                    textAlign: TextAlign.center),
                  const SizedBox(height: 16),
                  const Chip(
                    avatar: Icon(Icons.shield_outlined, size: 18),
                    label: Text('Safety-first by design')),
                ]),
              ),
            ),
          ),
        ),
      );
}
