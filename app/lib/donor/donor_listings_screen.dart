import 'package:cloud_functions/cloud_functions.dart';
import 'package:firebase_auth/firebase_auth.dart';
import 'package:material_ui/material_ui.dart';

class DonorListingsScreen extends StatefulWidget {
  const DonorListingsScreen({super.key});

  @override
  State<DonorListingsScreen> createState() => _DonorListingsScreenState();
}

class _DonorListingsScreenState extends State<DonorListingsScreen> {
  final _formKey = GlobalKey<FormState>();
  final _fields = <String, TextEditingController>{
    for (final key in [
      'title','batchCode','description','quantity','manufacturedDate','expiryDate',
      'pickupStart','pickupEnd','allergens','locality','district','state',
      'pincode','exactPickupAddress',
    ]) key: TextEditingController(),
  };
  String _foodCategory = 'sealedShelfStable';
  String _packagingType = 'manufacturerSealed';
  String _dateType = 'useBy';
  String _unit = 'pack';
  String _condition = 'intact';
  String _storageCondition = 'ambient';
  bool _saving = false;
  String? _message;

  @override
  void dispose() {
    for (final controller in _fields.values) {
      controller.dispose();
    }
    super.dispose();
  }

  String? _required(String? value) =>
      value == null || value.trim().isEmpty ? 'Required' : null;

  Future<void> _publish() async {
    if (!_formKey.currentState!.validate()) return;
    setState(() { _saving = true; _message = null; });
    try {
      final raw = (key) => _fields[key]!.text.trim();
      final result = await FirebaseFunctions.instance.httpsCallable('publishFoodListing').call({
        'listing': {
          'title': raw('title'),
          'batchCode': raw('batchCode'),
          'description': raw('description'),
          'foodCategory': _foodCategory,
          'packagingType': _packagingType,
          'dateType': _dateType,
          'manufacturedDate': raw('manufacturedDate'),
          'expiryDate': raw('expiryDate'),
          'quantity': double.tryParse(raw('quantity')) ?? 0,
          'unit': _unit,
          'allergens': raw('allergens').split(',').map((e) => e.trim()).where((e) => e.isNotEmpty).toList(),
          'condition': _condition,
          'storageCondition': _storageCondition,
          'pickupStart': raw('pickupStart'),
          'pickupEnd': raw('pickupEnd'),
          'locality': raw('locality'),
          'district': raw('district'),
          'state': raw('state'),
          'pincode': raw('pincode'),
          'exactPickupAddress': raw('exactPickupAddress'),
        },
      });
      if (mounted) setState(() => _message = 'Listing published: ${result.data['listingId']}');
      _formKey.currentState!.reset();
      for (final controller in _fields.values) { controller.clear(); }
    } on FirebaseFunctionsException catch (error) {
      if (mounted) setState(() => _message = error.message ?? 'Unable to publish listing.');
    } finally {
      if (mounted) setState(() => _saving = false);
    }
  }

  Widget _text(String key, String label, {String? hint, int maxLines = 1, TextInputType? keyboard}) =>
      TextFormField(
        controller: _fields[key],
        decoration: InputDecoration(labelText: label, hintText: hint, border: const OutlineInputBorder()),
        maxLines: maxLines,
        keyboardType: keyboard,
        validator: _required,
      );

  Widget _choice(String label, String value, List<DropdownMenuItem<String>> items, ValueChanged<String?> changed) =>
      DropdownButtonFormField<String>(
        value: value,
        decoration: InputDecoration(labelText: label, border: const OutlineInputBorder()),
        items: items,
        onChanged: changed,
      );

  @override
  Widget build(BuildContext context) => Scaffold(
    appBar: AppBar(title: const Text('Food listings')),
    body: ListView(padding: const EdgeInsets.all(16), children: [
      const Text('Packaged food only. This form records donor declarations; it does not certify food safety. Do not list cooked food, damaged packs, or food with unknown storage history.'),
      const SizedBox(height: 16),
      Form(key: _formKey, child: Column(crossAxisAlignment: CrossAxisAlignment.stretch, children: [
        _text('title', 'Food name'),
        const SizedBox(height: 12),
        _text('batchCode', 'Batch / lot number'),
        const SizedBox(height: 12),
        _text('description', 'Description', maxLines: 3),
        const SizedBox(height: 12),
        _choice('Food category', _foodCategory, const [
          DropdownMenuItem(value: 'sealedShelfStable', child: Text('Sealed shelf-stable')),
          DropdownMenuItem(value: 'sealedChilled', child: Text('Sealed chilled')),
          DropdownMenuItem(value: 'sealedFrozen', child: Text('Sealed frozen')),
        ], (v) => setState(() { _foodCategory = v!; _storageCondition = v == 'sealedChilled' ? 'chilled' : v == 'sealedFrozen' ? 'frozen' : 'ambient'; })),
        const SizedBox(height: 12),
        _choice('Packaging', _packagingType, const [
          DropdownMenuItem(value: 'manufacturerSealed', child: Text('Manufacturer sealed')),
          DropdownMenuItem(value: 'tamperEvident', child: Text('Tamper-evident')),
        ], (v) => setState(() => _packagingType = v!)),
        const SizedBox(height: 12),
        _choice('Date label type', _dateType, const [
          DropdownMenuItem(value: 'useBy', child: Text('Use-by')),
          DropdownMenuItem(value: 'bestBefore', child: Text('Best-before')),
        ], (v) => setState(() => _dateType = v!)),
        const SizedBox(height: 12),
        _text('manufacturedDate', 'Manufactured date (YYYY-MM-DD)', hint: '2026-12-01'),
        const SizedBox(height: 12),
        _text('expiryDate', 'Expiry / date-marked date (YYYY-MM-DD)', hint: '2027-01-15'),
        const SizedBox(height: 12),
        _text('quantity', 'Quantity', keyboard: const TextInputType.numberWithOptions(decimal: true)),
        const SizedBox(height: 12),
        _choice('Unit', _unit, const [
          DropdownMenuItem(value: 'kg', child: Text('kg')),
          DropdownMenuItem(value: 'g', child: Text('g')),
          DropdownMenuItem(value: 'litre', child: Text('litre')),
          DropdownMenuItem(value: 'ml', child: Text('ml')),
          DropdownMenuItem(value: 'pack', child: Text('pack')),
          DropdownMenuItem(value: 'box', child: Text('box')),
        ], (v) => setState(() => _unit = v!)),
        const SizedBox(height: 12),
        _text('allergens', 'Allergens (comma-separated)', hint: 'Contains wheat, milk; state known allergens'),
        const SizedBox(height: 12),
        _choice('Pack condition', _condition, const [
          DropdownMenuItem(value: 'intact', child: Text('Intact')),
          DropdownMenuItem(value: 'damaged', child: Text('Damaged')),
          DropdownMenuItem(value: 'unknown', child: Text('Unknown')),
        ], (v) => setState(() => _condition = v!)),
        const SizedBox(height: 12),
        _choice('Storage condition', _storageCondition, const [
          DropdownMenuItem(value: 'ambient', child: Text('Ambient')),
          DropdownMenuItem(value: 'chilled', child: Text('Chilled')),
          DropdownMenuItem(value: 'frozen', child: Text('Frozen')),
          DropdownMenuItem(value: 'unknown', child: Text('Unknown')),
        ], (v) => setState(() => _storageCondition = v!)),
        const SizedBox(height: 12),
        _text('pickupStart', 'Pickup start (ISO 8601 with timezone)', hint: '2027-01-02T10:00:00+05:30'),
        const SizedBox(height: 12),
        _text('pickupEnd', 'Pickup end (ISO 8601 with timezone)', hint: '2027-01-02T12:00:00+05:30'),
        const SizedBox(height: 12),
        _text('locality', 'Locality'),
        const SizedBox(height: 12),
        _text('district', 'District'),
        const SizedBox(height: 12),
        _text('state', 'State'),
        const SizedBox(height: 12),
        _text('pincode', 'PIN code', keyboard: TextInputType.number),
        const SizedBox(height: 12),
        _text('exactPickupAddress', 'Exact pickup address (private)', maxLines: 2),
        const SizedBox(height: 16),
        if (_message != null) Text(_message!),
        FilledButton.icon(onPressed: _saving ? null : _publish, icon: const Icon(Icons.publish), label: Text(_saving ? 'Publishing…' : 'Publish listing')),
      ])),
    ]),
  );
}
