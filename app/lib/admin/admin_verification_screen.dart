import 'package:cloud_functions/cloud_functions.dart';
import 'package:material_ui/material_ui.dart';

class AdminVerificationScreen extends StatefulWidget {
  const AdminVerificationScreen({super.key});

  @override
  State<AdminVerificationScreen> createState() => _AdminVerificationScreenState();
}

class _AdminVerificationScreenState extends State<AdminVerificationScreen> {
  List<Map<String, dynamic>> _entries = [];
  bool _loading = true;
  String? _error;

  @override
  void initState() {
    super.initState();
    _refresh();
  }

  Future<void> _refresh() async {
    setState(() { _loading = true; _error = null; });
    try {
      final result = await FirebaseFunctions.instance
          .httpsCallable('getVerificationQueue').call();
      final data = Map<String, dynamic>.from(result.data as Map);
      final rows = (data['entries'] as List? ?? [])
          .whereType<Map>()
          .map((row) => Map<String, dynamic>.from(row))
          .toList();
      if (mounted) setState(() => _entries = rows);
    } on FirebaseFunctionsException catch (error) {
      if (mounted) {
        setState(() =>
            _error = error.message ?? 'Could not load verification queue.');
      }
    } catch (_) {
      if (mounted) {
        setState(() => _error = 'Could not load verification queue.');
      }
    } finally {
      if (mounted) setState(() => _loading = false);
    }
  }

  Future<void> _review(Map<String, dynamic> entry, String decision) async {
    final reasonController = TextEditingController();
    var evidenceReviewed = false;
    final reason = await showDialog<String>(
      context: context,
      builder: (context) => StatefulBuilder(
        builder: (context, setDialogState) => AlertDialog(
          title: Text(decision == 'approve' ? 'Approve profile?' : 'Reject profile?'),
          content: Column(
            mainAxisSize: MainAxisSize.min,
            children: [
              TextField(
                controller: reasonController,
                onChanged: (_) => setDialogState(() {}),
                maxLength: 500,
                maxLines: 3,
                decoration: const InputDecoration(
                  labelText: 'Review note (required for rejection)'),
              ),
              if (decision == 'approve')
                CheckboxListTile(
                  contentPadding: EdgeInsets.zero,
                  value: evidenceReviewed,
                  onChanged: (value) => setDialogState(() =>
                      evidenceReviewed = value ?? false),
                  title: const Text(
                    'I checked the required identity / registration evidence under the approved ShareBite policy.'),
                  controlAffinity: ListTileControlAffinity.leading,
                ),
            ],
          ),
          actions: [
            TextButton(onPressed: () => Navigator.pop(context),
                child: const Text('Cancel')),
            FilledButton(
              onPressed: (decision == 'reject' && reasonController.text.trim().isEmpty) ||
                      (decision == 'approve' && !evidenceReviewed)
                  ? null
                  : () => Navigator.pop(context, reasonController.text.trim()),
              child: const Text('Confirm'),
            ),
          ],
        ),
      ),
    );
    reasonController.dispose();
    if (reason == null) return;

    try {
      await FirebaseFunctions.instance.httpsCallable('adminReviewProfile').call({
        'uid': entry['uid'],
        'decision': decision,
        'reason': reason,
        'evidenceReviewed': decision == 'approve',
      });
      await _refresh();
    } on FirebaseFunctionsException catch (error) {
      if (mounted) {
        setState(() => _error = error.message ?? 'Review action failed.');
      }
    } catch (_) {
      if (mounted) setState(() => _error = 'Review action failed.');
    }
  }

  @override
  Widget build(BuildContext context) => Scaffold(
        appBar: AppBar(title: const Text('Verification queue'),
            actions: [IconButton(onPressed: _refresh,
              icon: const Icon(Icons.refresh), tooltip: 'Refresh')]),
        body: _loading
            ? const Center(child: CircularProgressIndicator())
            : _error != null
                ? Center(child: Text(_error!))
                : _entries.isEmpty
                    ? const Center(child: Text('No profiles are awaiting review.'))
                    : ListView.builder(
                        padding: const EdgeInsets.all(16),
                        itemCount: _entries.length,
                        itemBuilder: (context, index) {
                          final entry = _entries[index];
                          final profile = entry['profile'] is Map
                              ? Map<String, dynamic>.from(entry['profile'] as Map)
                              : <String, dynamic>{};
                          final role = entry['requestedRole']?.toString() ?? 'unknown';
                          final title = profile['organisationName'] ??
                              profile['publicName'] ?? profile['contactName'] ??
                              entry['email'] ?? entry['uid'];
                          final details = [
                            'Role: $role',
                            'Contact: ${profile['contactName'] ?? '—'}',
                            'Phone: ${profile['phone'] ?? '—'}',
                            'Area: ${profile['locality'] ?? '—'}, ${profile['district'] ?? '—'}',
                            'PIN: ${profile['pincode'] ?? '—'}',
                            if (role == 'ngo')
                              'Registration category: ${profile['registrationCategory'] ?? '—'}',
                            if (role == 'ngo')
                              'Service PINs: ${(profile['servicePincodes'] as List? ?? []).join(', ')}',
                            if (role == 'volunteer')
                              'Transport: ${profile['transportMode'] ?? '—'}',
                          ];
                          return Card(
                            margin: const EdgeInsets.only(bottom: 12),
                            child: Padding(
                              padding: const EdgeInsets.all(16),
                              child: Column(
                                crossAxisAlignment: CrossAxisAlignment.start,
                                children: [
                                  Text(title.toString(),
                                      style: Theme.of(context).textTheme.titleMedium),
                                  const SizedBox(height: 8),
                                  for (final line in details) Text(line),
                                  const SizedBox(height: 12),
                                  Wrap(spacing: 8, children: [
                                    OutlinedButton(
                                      onPressed: () => _review(entry, 'reject'),
                                      child: const Text('Reject')),
                                    FilledButton(
                                      onPressed: () => _review(entry, 'approve'),
                                      child: const Text('Approve')),
                                  ]),
                                ],
                              ),
                            ),
                          );
                        },
                      ),
      );
}
