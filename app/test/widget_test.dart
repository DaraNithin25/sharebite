import 'package:flutter_test/flutter_test.dart';
import 'package:sharebite/main.dart';

void main() {
  testWidgets('foundation screen shows ShareBite safety message',
      (tester) async {
    await tester.pumpWidget(const ShareBiteApp());

    expect(find.text('ShareBite'), findsOneWidget);
    expect(
      find.text('Rescue good food. Deliver it responsibly.'),
      findsOneWidget,
    );
    expect(find.text('Safety-first by design'), findsOneWidget);
  });
}
