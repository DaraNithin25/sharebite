import 'package:flutter_test/flutter_test.dart';
import 'package:sharebite/main.dart';

void main() {
  testWidgets('shows Firebase setup guidance when configuration is absent',
      (tester) async {
    await tester.pumpWidget(const ShareBiteApp(firebaseReady: false));
    expect(find.text('ShareBite'), findsOneWidget);
    expect(find.textContaining('Firebase is not configured'), findsOneWidget);
    expect(find.text('Safety-first by design'), findsOneWidget);
  });
}
