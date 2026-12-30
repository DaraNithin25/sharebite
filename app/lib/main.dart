import 'package:flutter/material.dart';

void main() {
  runApp(const ShareBiteApp());
}

/// Module 0 application shell. Feature navigation and Firebase integration
/// are intentionally deferred to their approved modules.
class ShareBiteApp extends StatelessWidget {
  const ShareBiteApp({super.key});

  @override
  Widget build(BuildContext context) {
    const brandGreen = Color(0xFF176B4D);

    return MaterialApp(
      title: 'ShareBite',
      debugShowCheckedModeBanner: false,
      theme: ThemeData(
        colorScheme: ColorScheme.fromSeed(
          seedColor: brandGreen,
          brightness: Brightness.light,
        ),
        useMaterial3: true,
      ),
      home: const _FoundationScreen(),
    );
  }
}

class _FoundationScreen extends StatelessWidget {
  const _FoundationScreen();

  @override
  Widget build(BuildContext context) {
    return Scaffold(
      body: SafeArea(
        child: Center(
          child: Padding(
            padding: const EdgeInsets.all(24),
            child: ConstrainedBox(
              constraints: const BoxConstraints(maxWidth: 480),
              child: Column(
                mainAxisSize: MainAxisSize.min,
                children: [
                  const Icon(
                    Icons.volunteer_activism_outlined,
                    size: 64,
                    color: Color(0xFF176B4D),
                  ),
                  const SizedBox(height: 20),
                  Text(
                    'ShareBite',
                    style: Theme.of(context).textTheme.headlineLarge?.copyWith(
                          fontWeight: FontWeight.bold,
                        ),
                  ),
                  const SizedBox(height: 8),
                  Text(
                    'Rescue good food. Deliver it responsibly.',
                    textAlign: TextAlign.center,
                    style: Theme.of(context).textTheme.titleMedium,
                  ),
                  const SizedBox(height: 24),
                  const Text(
                    'Project foundation ready. Sign-in, verification and '
                    'food workflows will be added in approved modules.',
                    textAlign: TextAlign.center,
                  ),
                  const SizedBox(height: 16),
                  const Chip(
                    avatar: Icon(Icons.shield_outlined, size: 18),
                    label: Text('Safety-first by design'),
                  ),
                ],
              ),
            ),
          ),
        ),
      ),
    );
  }
}
