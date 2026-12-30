import 'package:cloud_functions/cloud_functions.dart';
import 'package:material_ui/material_ui.dart';

class ProfileSubmissionScreen extends StatefulWidget {
  const ProfileSubmissionScreen({super.key});

  @override
  State<ProfileSubmissionScreen> createState() => _ProfileSubmissionScreenState();
}

class _ProfileSubmissionScreenState extends State<ProfileSubmissionScreen> {
  final _formKey = GlobalKey<FormState>();
  final _controllers = <String, TextEditingController>{
    for (final key in [
      'contactName', 'phone', 'locality', 'district', 'state', 'pincode',
      'publicName', 'organisationName', 'servicePincodes',
    ]) key: TextEditingController(),
  };
  String? _role;
  String _donorType = 'individual';
  String _registrationCategory = 'trust';
  String _transportMode = 'walking';
  String _profileStatus = 'not_started';
  String _verificationStatus = 'unverified';
  bool _loading = true;
  bool _saving = false;
  String? _error;
  String? _success;

  @override
  void initState() {
    super.initState();
    _load();
  }

  @override
  void dispose() {
    for (final controller in _controllers.values) {
      controller.dispose();
    }
    super.dispose();
  }

  Future<void> _load() async {
    setState(() { _loading = true; _error = null; });
    try {
      final result = await FirebaseFunctions.instance
          .httpsCallable('getMyProfileContext').call();
      final data = Map<String, dynamic>.from(result.data as Map);
      final profile = data['profile'] is Map
          ? Map<String, dynamic>.from(data['profile'] as Map)
          : <String, dynamic>{};
      _role = data['requestedRole'] as String?;
      _profileStatus = data['profileStatus'] as String? ?? 'not_started';
      _verificationStatus = data['verificationStatus'] as String? ?? 'unverified';
      for (final key in [
        'contactName', 'phone', 'locality', 'district', 'state', 'pincode',
        'publicName', 'organisationName',
      ]) {
        _controllers[key]!.text = profile[key]?.toString() ?? '';
      }
      _controllers['servicePincodes']!.text =
          (profile['servicePincodes'] as List?)?.join(', ') ?? '';
      _donorType = profile['donorType'] as String? ?? 'individual';
      _registrationCategory =
          profile['registrationCategory'] as String? ?? 'trust';
      _transportMode = profile['transportMode'] as String? ?? 'walking';
    } on FirebaseFunctionsException catch (error) {
      _error = error.message ?? 'Could not load your profile.';
    } catch (_) {
      _error = 'Could not load your profile. Please retry.';
    } finally {
      if (mounted) setState(() => _loading = false);
    }
  }

  String? _required(String? value) =>
      value == null || value.trim().length < 2 ? 'This field is required.' : null;

  Future<void> _submit() async {
    if (!_formKey.currentState!.validate() || _role == null) return;
    setState(() { _saving = true; _error = null; _success = null; });
    final profile = <String, Object?>{
      for (final key in [
        'contactName', 'phone', 'locality', 'district', 'state', 'pincode',
      ]) key: _controllers[key]!.text.trim(),
    };
    if (_role == 'donor') {
      profile['donorType'] = _donorType;
      profile['publicName'] = _controllers['publicName']!.text.trim();
    } else if (_role == 'ngo') {
      profile['organisationName'] = _controllers['organisationName']!.text.trim();
      profile['registrationCategory'] = _registrationCategory;
      profile['servicePincodes'] = _controllers['servicePincodes']!.text
          .split(',').map((value) => value.trim()).where((value) => value.isNotEmpty).toList();
    } else if (_role == 'volunteer') {
      profile['transportMode'] = _transportMode;
    }
    try {
      await FirebaseFunctions.instance.httpsCallable('submitRoleProfile')
          .call(<String, Object?>{'profile': profile});
      if (mounted) {
        setState(() {
          _success = 'Profile submitted. Your account remains restricted until review is complete.';
        });
      }
      await _load();
    } on FirebaseFunctionsException catch (error) {
      if (mounted) {
        setState(() => _error = error.message ?? 'Profile submission failed.');
      }
    } catch (_) {
      if (mounted) {
        setState(() => _error = 'Profile submission failed. Please retry.');
      }
    } finally {
      if (mounted) setState(() => _saving = false);
    }
  }

  @override
  Widget build(BuildContext context) => Scaffold(
        appBar: AppBar(title: const Text('Profile & verification')),
        body: _loading
            ? const Center(child: CircularProgressIndicator())
            : _role == null
                ? Center(child: Text(_error ?? 'No role request found.'))
                : ListView(
                    padding: const EdgeInsets.all(20),
                    children: [
                      Text('Your requested role: $_role',
                          style: Theme.of(context).textTheme.titleLarge),
                      const SizedBox(height: 8),
                      Wrap(spacing: 8, children: [
                        Chip(label: Text('Profile: $_profileStatus')),
                        Chip(label: Text('Verification: $_verificationStatus')),
                      ]),
                      const Text(
                        'Submitting this form does not verify your account. '
                        'An administrator must review the information separately. '
                        'Do not enter passwords, identity numbers or upload private documents here.',
                      ),
                      const SizedBox(height: 20),
                      if (_error != null)
                        Text(_error!, style: TextStyle(
                          color: Theme.of(context).colorScheme.error)),
                      if (_success != null)
                        Text(_success!, style: TextStyle(
                          color: Theme.of(context).colorScheme.primary)),
                      Form(
                        key: _formKey,
                        child: Column(
                          children: [
                            _field('contactName', 'Contact person name'),
                            _field('phone', 'Indian mobile number',
                                keyboard: TextInputType.phone),
                            _field('locality', 'Locality / area'),
                            _field('district', 'District'),
                            _field('state', 'State'),
                            _field('pincode', 'PIN code',
                                keyboard: TextInputType.number),
                            if (_role == 'donor') ...[
                              DropdownButtonFormField<String>(
                                initialValue: _donorType,
                                decoration: const InputDecoration(labelText: 'Donor type'),
                                items: const [
                                  DropdownMenuItem(value: 'individual', child: Text('Individual')),
                                  DropdownMenuItem(value: 'business', child: Text('Business')),
                                  DropdownMenuItem(value: 'organisation', child: Text('Organisation')),
                                ],
                                onChanged: (value) => setState(() =>
                                    _donorType = value ?? 'individual'),
                              ),
                              _field('publicName', 'Display name'),
                            ],
                            if (_role == 'ngo') ...[
                              _field('organisationName', 'Organisation name'),
                              DropdownButtonFormField<String>(
                                initialValue: _registrationCategory,
                                decoration: const InputDecoration(
                                  labelText: 'Registration category'),
                                items: const [
                                  DropdownMenuItem(value: 'trust', child: Text('Trust')),
                                  DropdownMenuItem(value: 'society', child: Text('Society')),
                                  DropdownMenuItem(value: 'section8', child: Text('Section 8 company')),
                                  DropdownMenuItem(value: 'other', child: Text('Other / to be reviewed')),
                                ],
                                onChanged: (value) => setState(() =>
                                    _registrationCategory = value ?? 'other'),
                              ),
                              _field('servicePincodes',
                                  'Service PIN codes (comma-separated)'),
                            ],
                            if (_role == 'volunteer')
                              DropdownButtonFormField<String>(
                                initialValue: _transportMode,
                                decoration: const InputDecoration(
                                  labelText: 'Transport available'),
                                items: const [
                                  DropdownMenuItem(value: 'walking', child: Text('Walking / public transport')),
                                  DropdownMenuItem(value: 'bicycle', child: Text('Bicycle')),
                                  DropdownMenuItem(value: 'twoWheeler', child: Text('Two-wheeler')),
                                  DropdownMenuItem(value: 'car', child: Text('Car')),
                                  DropdownMenuItem(value: 'van', child: Text('Van')),
                                  DropdownMenuItem(value: 'other', child: Text('Other')),
                                ],
                                onChanged: (value) => setState(() =>
                                    _transportMode = value ?? 'walking'),
                              ),
                            const SizedBox(height: 20),
                            if (_verificationStatus == 'verified')
                              const Text(
                                'Your profile is verified. Contact support if your details need to change.',
                                textAlign: TextAlign.center,
                              )
                            else
                              FilledButton(
                                onPressed: _saving ? null : _submit,
                                child: _saving
                                    ? const SizedBox(height: 18, width: 18,
                                        child: CircularProgressIndicator(strokeWidth: 2))
                                    : const Text('Submit for review'),
                              ),
                          ],
                        ),
                      ),
                    ],
                  ),
      );

  Widget _field(String key, String label, {TextInputType? keyboard}) =>
      Padding(
        padding: const EdgeInsets.only(bottom: 12),
        child: TextFormField(
          controller: _controllers[key],
          keyboardType: keyboard,
          decoration: InputDecoration(labelText: label),
          validator: _required,
        ),
      );
}
