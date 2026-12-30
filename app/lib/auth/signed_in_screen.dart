import 'package:cloud_functions/cloud_functions.dart';
import 'package:firebase_auth/firebase_auth.dart';
import 'package:material_ui/material_ui.dart';

import '../admin/admin_verification_screen.dart';
import '../profile/profile_submission_screen.dart';
import '../donor/donor_listings_screen.dart';
import '../ngo/ngo_operations_screen.dart';

class SignedInScreen extends StatefulWidget {
  const SignedInScreen({required this.user, super.key});
  final User user;

  @override
  State<SignedInScreen> createState() => _SignedInScreenState();
}

class _SignedInScreenState extends State<SignedInScreen> {
  String _role = 'pending';
  bool _verified = false;
  String? _requestedRole;
  bool _loading = true;

  @override
  void initState() {
    super.initState();
    _refreshClaims();
  }

  Future<void> _refreshClaims() async {
    setState(() => _loading = true);
    try {
      final token = await widget.user.getIdTokenResult(true);
      final claims = token.claims ?? <String, dynamic>{};
      _role = claims['role'] as String? ?? 'pending';
      _verified = claims['verified'] == true;
      try {
        final context = await FirebaseFunctions.instance
            .httpsCallable('getMyProfileContext')
            .call();
        final profileContext = Map<String, dynamic>.from(context.data as Map);
        _requestedRole = profileContext['requestedRole'] as String?;
      } on FirebaseFunctionsException {
        _requestedRole = null;
      }
    } on FirebaseAuthException {
      _role = 'pending';
      _verified = false;
      _requestedRole = null;
    } finally {
      if (mounted) setState(() => _loading = false);
    }
  }

  @override
  Widget build(BuildContext context) => Scaffold(
        appBar: AppBar(title: const Text('ShareBite'), actions: [
          IconButton(
            tooltip: 'Sign out',
            onPressed: () => FirebaseAuth.instance.signOut(),
            icon: const Icon(Icons.logout),
          ),
        ]),
        body: Center(
          child: Padding(
            padding: const EdgeInsets.all(24),
            child: ConstrainedBox(
              constraints: const BoxConstraints(maxWidth: 480),
              child: Column(mainAxisSize: MainAxisSize.min, children: [
                const Icon(Icons.account_circle_outlined,
                    size: 56, color: Color(0xFF176B4D)),
                const SizedBox(height: 16),
                Text(widget.user.displayName ?? widget.user.email ?? 'Account',
                    style: Theme.of(context).textTheme.titleLarge),
                Text(widget.user.email ?? ''),
                const SizedBox(height: 20),
                if (_loading)
                  const CircularProgressIndicator()
                else ...[
                  Chip(label: Text('Role: $_role')),
                  Chip(label: Text(_verified
                      ? 'Verified'
                      : 'Awaiting verification')),
                  const SizedBox(height: 12),
                  const Text(
                    'Role permissions are issued by the trusted backend. '
                    'Registration alone does not grant NGO or volunteer privileges.',
                    textAlign: TextAlign.center,
                  ),
                  const SizedBox(height: 16),
                  if (_role != 'admin')
                    SizedBox(
                      width: double.infinity,
                      child: FilledButton.icon(
                        onPressed: () => Navigator.of(context).push(
                          MaterialPageRoute<void>(
                            builder: (_) => const ProfileSubmissionScreen(),
                          ),
                        ),
                        icon: const Icon(Icons.assignment_ind_outlined),
                        label: const Text('Complete profile / view status'),
                      ),
                    ),
                  if (_role == 'ngo' || _requestedRole == 'ngo')
                    SizedBox(
                      width: double.infinity,
                      child: FilledButton.icon(
                        onPressed: () => Navigator.of(context).push(
                          MaterialPageRoute<void>(builder: (_) => const NgoOperationsScreen()),
                        ),
                        icon: const Icon(Icons.warehouse_outlined),
                        label: const Text('NGO needs & storage details'),
                      ),
                    ),
                  if (_role == 'donor' && _verified)
                    SizedBox(
                      width: double.infinity,
                      child: FilledButton.icon(
                        onPressed: () => Navigator.of(context).push(
                          MaterialPageRoute<void>(builder: (_) => const DonorListingsScreen()),
                        ),
                        icon: const Icon(Icons.inventory_2_outlined),
                        label: const Text('Manage food listings'),
                      ),
                    ),
                  if (_role == 'admin' && _verified)
                    SizedBox(
                      width: double.infinity,
                      child: FilledButton.icon(
                        onPressed: () => Navigator.of(context).push(
                          MaterialPageRoute<void>(
                            builder: (_) => const AdminVerificationScreen(),
                          ),
                        ),
                        icon: const Icon(Icons.verified_user_outlined),
                        label: const Text('Review verification requests'),
                      ),
                    ),
                  TextButton.icon(
                    onPressed: _refreshClaims,
                    icon: const Icon(Icons.refresh),
                    label: const Text('Refresh access status'),
                  ),
                ],
              ]),
            ),
          ),
        ),
      );
}
