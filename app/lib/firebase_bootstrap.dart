import 'package:firebase_core/firebase_core.dart';

/// Reads Firebase configuration from --dart-define values.
/// No project identifiers or credentials are committed to source control.
Future<bool> initializeShareBiteFirebase() async {
  const apiKey = String.fromEnvironment('FIREBASE_API_KEY');
  const appId = String.fromEnvironment('FIREBASE_APP_ID');
  const messagingSenderId = String.fromEnvironment('FIREBASE_MESSAGING_SENDER_ID');
  const projectId = String.fromEnvironment('FIREBASE_PROJECT_ID');
  const authDomain = String.fromEnvironment('FIREBASE_AUTH_DOMAIN');
  const storageBucket = String.fromEnvironment('FIREBASE_STORAGE_BUCKET');

  if (apiKey.isEmpty || appId.isEmpty ||
      messagingSenderId.isEmpty || projectId.isEmpty) {
    return false;
  }

  try {
    await Firebase.initializeApp(options: FirebaseOptions(
      apiKey: apiKey,
      appId: appId,
      messagingSenderId: messagingSenderId,
      projectId: projectId,
      authDomain: authDomain.isEmpty ? null : authDomain,
      storageBucket: storageBucket.isEmpty ? null : storageBucket,
    ));
    return true;
  } on FirebaseException {
    return false;
  }
}
