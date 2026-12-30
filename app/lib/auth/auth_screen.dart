import 'package:cloud_functions/cloud_functions.dart';
import 'package:firebase_auth/firebase_auth.dart';
import 'package:material_ui/material_ui.dart';

class AuthScreen extends StatefulWidget {
  const AuthScreen({super.key});

  @override
  State<AuthScreen> createState() => _AuthScreenState();
}

class _AuthScreenState extends State<AuthScreen> {
  final _formKey = GlobalKey<FormState>();
  final _email = TextEditingController();
  final _password = TextEditingController();
  final _name = TextEditingController();
  bool _registering = false;
  bool _busy = false;
  bool _obscurePassword = true;
  String _requestedRole = 'donor';
  String? _message;
  bool _isError = false;

  @override
  void dispose() {
    _email.dispose();
    _password.dispose();
    _name.dispose();
    super.dispose();
  }

  Future<void> _submit() async {
    if (!_formKey.currentState!.validate()) return;
    setState(() { _busy = true; _message = null; });
    try {
      if (_registering) {
        final credential = await FirebaseAuth.instance.createUserWithEmailAndPassword(
          email: _email.text.trim(), password: _password.text);
        final displayName = _name.text.trim();
        if (displayName.isNotEmpty) await credential.user?.updateDisplayName(displayName);
        await FirebaseFunctions.instance.httpsCallable('requestAccountRole')
            .call(<String, Object?>{'requestedRole': _requestedRole});
      } else {
        await FirebaseAuth.instance.signInWithEmailAndPassword(
          email: _email.text.trim(), password: _password.text);
      }
    } on FirebaseAuthException catch (error) {
      _showMessage(_authError(error), isError: true);
    } on FirebaseFunctionsException catch (error) {
      _showMessage(error.message ??
          'Account created, but role request failed. Contact support before using role-specific features.',
          isError: true);
    } catch (_) {
      _showMessage('Something went wrong. Please try again.', isError: true);
    } finally {
      if (mounted) setState(() => _busy = false);
    }
  }

  Future<void> _resetPassword() async {
    final email = _email.text.trim();
    if (!email.contains('@') || !email.contains('.')) {
      _showMessage('Enter a valid email address first.', isError: true);
      return;
    }
    setState(() { _busy = true; _message = null; });
    try {
      await FirebaseAuth.instance.sendPasswordResetEmail(email: email);
      _showMessage('If an account exists for that address, a reset email will be sent.',
          isError: false);
    } on FirebaseAuthException catch (error) {
      _showMessage(_authError(error), isError: true);
    } finally {
      if (mounted) setState(() => _busy = false);
    }
  }

  void _showMessage(String message, {required bool isError}) {
    if (!mounted) return;
    setState(() { _message = message; _isError = isError; });
  }

  String _authError(FirebaseAuthException error) {
    switch (error.code) {
      case 'invalid-email': return 'Enter a valid email address.';
      case 'user-disabled': return 'This account has been disabled. Contact support.';
      case 'user-not-found':
      case 'wrong-password':
      case 'invalid-credential': return 'Email or password is incorrect.';
      case 'email-already-in-use': return 'An account already exists for this email.';
      case 'weak-password': return 'Choose a stronger password (at least 8 characters).';
      case 'too-many-requests': return 'Too many attempts. Please wait and try again.';
      case 'network-request-failed': return 'Network unavailable. Check your connection and retry.';
      default: return 'Authentication failed. Please try again.';
    }
  }

  @override
  Widget build(BuildContext context) => Scaffold(
        body: SafeArea(
          child: Center(
            child: SingleChildScrollView(
              padding: const EdgeInsets.all(24),
              child: ConstrainedBox(
                constraints: const BoxConstraints(maxWidth: 440),
                child: Form(
                  key: _formKey,
                  child: Column(
                    crossAxisAlignment: CrossAxisAlignment.stretch,
                    children: [
                      const Icon(Icons.volunteer_activism_outlined,
                          size: 56, color: Color(0xFF176B4D)),
                      const SizedBox(height: 12),
                      Text('ShareBite', textAlign: TextAlign.center,
                          style: Theme.of(context).textTheme.headlineLarge),
                      const SizedBox(height: 8),
                      Text(_registering ? 'Create your account' : 'Welcome back',
                          textAlign: TextAlign.center,
                          style: Theme.of(context).textTheme.titleLarge),
                      const SizedBox(height: 24),
                      if (_registering) ...[
                        TextFormField(
                          controller: _name,
                          textCapitalization: TextCapitalization.words,
                          decoration: const InputDecoration(labelText: 'Full name'),
                          validator: (value) => value == null || value.trim().isEmpty
                              ? 'Enter your name.' : null,
                        ),
                        const SizedBox(height: 12),
                      ],
                      TextFormField(
                        controller: _email,
                        keyboardType: TextInputType.emailAddress,
                        autofillHints: const [AutofillHints.email],
                        decoration: const InputDecoration(
                          labelText: 'Email address',
                          prefixIcon: Icon(Icons.email_outlined)),
                        validator: (value) {
                          final email = value?.trim() ?? '';
                          return email.contains('@') && email.contains('.')
                              ? null : 'Enter a valid email address.';
                        },
                      ),
                      const SizedBox(height: 12),
                      TextFormField(
                        controller: _password,
                        obscureText: _obscurePassword,
                        autofillHints: _registering
                            ? const [AutofillHints.newPassword]
                            : const [AutofillHints.password],
                        decoration: InputDecoration(
                          labelText: 'Password',
                          prefixIcon: const Icon(Icons.lock_outline),
                          suffixIcon: IconButton(
                            onPressed: () => setState(() => _obscurePassword = !_obscurePassword),
                            icon: Icon(_obscurePassword
                                ? Icons.visibility_outlined : Icons.visibility_off_outlined)),
                        ),
                        validator: (value) => value == null || value.length < 8
                            ? 'Use at least 8 characters.' : null,
                      ),
                      if (_registering) ...[
                        const SizedBox(height: 12),
                        DropdownButtonFormField<String>(
                          initialValue: _requestedRole,
                          decoration: const InputDecoration(labelText: 'I want to join as'),
                          items: const [
                            DropdownMenuItem(value: 'donor', child: Text('Food donor')),
                            DropdownMenuItem(value: 'ngo', child: Text('NGO / distributor')),
                            DropdownMenuItem(value: 'volunteer', child: Text('Volunteer')),
                          ],
                          onChanged: _busy ? null : (value) =>
                              setState(() => _requestedRole = value ?? 'donor'),
                        ),
                        const SizedBox(height: 8),
                        const Text(
                          'NGO and volunteer access requires administrator verification. '
                          'Selecting a role does not grant access.',
                          style: TextStyle(fontSize: 12)),
                      ],
                      const SizedBox(height: 16),
                      if (_message != null)
                        Padding(
                          padding: const EdgeInsets.only(bottom: 12),
                          child: Text(_message!, style: TextStyle(
                            color: _isError ? Theme.of(context).colorScheme.error
                                : Theme.of(context).colorScheme.primary)),
                        ),
                      FilledButton(
                        onPressed: _busy ? null : _submit,
                        child: _busy
                            ? const SizedBox(height: 20, width: 20,
                                child: CircularProgressIndicator(strokeWidth: 2))
                            : Text(_registering ? 'Create account' : 'Sign in'),
                      ),
                      if (!_registering)
                        TextButton(onPressed: _busy ? null : _resetPassword,
                            child: const Text('Forgot password?')),
                      TextButton(
                        onPressed: _busy ? null : () => setState(() {
                          _registering = !_registering; _message = null;
                        }),
                        child: Text(_registering
                            ? 'Already have an account? Sign in'
                            : 'New to ShareBite? Create an account')),
                    ],
                  ),
                ),
              ),
            ),
          ),
        ),
      );
}
