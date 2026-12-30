import 'package:cloud_functions/cloud_functions.dart';
import 'package:material_ui/material_ui.dart';

class NgoOperationsScreen extends StatefulWidget {
  const NgoOperationsScreen({super.key});
  @override
  State<NgoOperationsScreen> createState() => _NgoOperationsScreenState();
}
class _NgoOperationsScreenState extends State<NgoOperationsScreen> {
  final _formKey=GlobalKey<FormState>();
  final _notes=TextEditingController();
  final _fields=<String,TextEditingController>{for(final k in ['needShelf','capacityShelf','loadShelf','needChilled','capacityChilled','loadChilled','needFrozen','capacityFrozen','loadFrozen','servicePincodes']) k:TextEditingController()};
  final Map<String,bool> _selected={'sealedShelfStable':true,'sealedChilled':false,'sealedFrozen':false};
  bool _loading=true,_saving=false,_hasData=false;
  String _reviewStatus='not_submitted';
  String? _error,_success;
  @override
  void initState(){super.initState();_load();}
  @override
  void dispose(){_notes.dispose();for(final c in _fields.values){c.dispose();}super.dispose();}
  Future<void> _load() async {
    setState(()=>_loading=true);
    try{
      final result=await FirebaseFunctions.instance.httpsCallable('getMyNgoOperationsProfile').call();
      final data=Map<String,dynamic>.from(result.data as Map);
      final ops=data['operations'] is Map?Map<String,dynamic>.from(data['operations'] as Map):<String,dynamic>{};
      _hasData=ops.isNotEmpty;
      if(_hasData){
        final cats=List<String>.from(ops['acceptedFoodCategories'] as List? ?? []);
        for(final k in _selected.keys){_selected[k]=cats.contains(k);}
        final needs=Map<String,dynamic>.from(ops['weeklyNeedKg'] as Map? ?? {});
        final storage=Map<String,dynamic>.from(ops['storage'] as Map? ?? {});
        const mapping={'sealedShelfStable':['needShelf','capacityShelf','loadShelf'],'sealedChilled':['needChilled','capacityChilled','loadChilled'],'sealedFrozen':['needFrozen','capacityFrozen','loadFrozen']};
        for(final e in mapping.entries){final s=Map<String,dynamic>.from(storage[e.key] as Map? ?? {});_fields[e.value[0]]!.text=needs[e.key]?.toString()??'';_fields[e.value[1]]!.text=s['capacityKg']?.toString()??'';_fields[e.value[2]]!.text=s['currentLoadKg']?.toString()??'';}
        _fields['servicePincodes']!.text=(ops['servicePincodes'] as List? ?? []).join(', ');
        _notes.text=ops['operatingNotes']?.toString()??'';
        _reviewStatus=ops['operationalReviewStatus']?.toString()??'not_reviewed';
      }
      _error=null;
    }on FirebaseFunctionsException catch(e){_error=e.message??'Could not load NGO operations.';}
    catch(_){_error='Could not load NGO operations. Please retry.';}
    finally{if(mounted)setState(()=>_loading=false);}
  }
  String? _positive(String? v){final n=double.tryParse(v?.trim()??'');return n==null||!n.isFinite||n<=0?'Enter a positive number.':null;}
  String? _nonnegative(String? v){final n=double.tryParse(v?.trim()??'');return n==null||!n.isFinite||n<0?'Enter zero or a positive number.':null;}
  Widget _number(String key,String label,{bool zero=false})=>TextFormField(controller:_fields[key],keyboardType:const TextInputType.numberWithOptions(decimal:true),decoration:InputDecoration(labelText:label),validator:zero?_nonnegative:_positive);
  Widget _category(String label,String key,String need,String cap,String load){
    if(!_selected[key]!)return const SizedBox.shrink();
    return Column(crossAxisAlignment:CrossAxisAlignment.start,children:[const Divider(height:28),Text(label,style:const TextStyle(fontWeight:FontWeight.bold)),_number(need,'Estimated weekly need (kg)'),_number(cap,'Declared storage capacity (kg)'),_number(load,'Current storage load (kg)',zero:true)]);
  }
  Future<void> _save() async {
    if(!_formKey.currentState!.validate())return;
    final cats=_selected.entries.where((e)=>e.value).map((e)=>e.key).toList();
    if(cats.isEmpty){setState(()=>_error='Select at least one food category.');return;}
    final pins=_fields['servicePincodes']!.text.split(',').map((v)=>v.trim()).where((v)=>v.isNotEmpty).toList();
    if(pins.isEmpty){setState(()=>_error='Enter at least one service PIN code.');return;}
    const mapping={'sealedShelfStable':['needShelf','capacityShelf','loadShelf'],'sealedChilled':['needChilled','capacityChilled','loadChilled'],'sealedFrozen':['needFrozen','capacityFrozen','loadFrozen']};
    final needs=<String,Object?>{},storage=<String,Object?>{};
    for(final cat in cats){final f=mapping[cat]!;needs[cat]=double.parse(_fields[f[0]]!.text.trim());storage[cat]={'capacityKg':double.parse(_fields[f[1]]!.text.trim()),'currentLoadKg':double.parse(_fields[f[2]]!.text.trim())};}
    setState(()=>_saving=true);
    try{
      await FirebaseFunctions.instance.httpsCallable('saveNgoOperationsProfile').call({'operations':{'acceptedFoodCategories':cats,'weeklyNeedKg':needs,'storage':storage,'servicePincodes':pins,'operatingNotes':_notes.text.trim()}});
      if(mounted)setState(()=>_success='Saved as self-reported information. This does not verify storage or enable allocation.');
      await _load();
    }on FirebaseFunctionsException catch(e){if(mounted)setState(()=>_error=e.message??'Save failed.');}
    catch(_){if(mounted)setState(()=>_error='Save failed. Please retry.');}
    finally{if(mounted)setState(()=>_saving=false);}
  }
  @override
  Widget build(BuildContext context)=>Scaffold(appBar:AppBar(title:const Text('NGO needs & storage')),body:_loading?const Center(child:CircularProgressIndicator()):ListView(padding:const EdgeInsets.all(20),children:[
    const Text('Declare the packaged-food categories you accept, your estimated weekly needs, and storage capacity. All quantities are in kilograms (kg).'),
    const SizedBox(height:8),
    const Text('These details are self-reported. They are not an inspection, proof of cold-chain capability, or approval to receive food.'),
    if(_hasData)Chip(label:Text('Operational review: $_reviewStatus')),
    if(_error!=null)Text(_error!,style:TextStyle(color:Theme.of(context).colorScheme.error)),
    if(_success!=null)Text(_success!,style:TextStyle(color:Theme.of(context).colorScheme.primary)),
    Form(key:_formKey,child:Column(crossAxisAlignment:CrossAxisAlignment.start,children:[
      const SizedBox(height:16),const Text('Food categories accepted',style:TextStyle(fontWeight:FontWeight.bold)),
      for(final e in _selected.entries)CheckboxListTile(contentPadding:EdgeInsets.zero,title:Text(switch(e.key){'sealedShelfStable'=>'Sealed shelf-stable','sealedChilled'=>'Sealed chilled',_=>'Sealed frozen'}),value:e.value,onChanged:(v)=>setState(()=>_selected[e.key]=v??false)),
      _category('Sealed shelf-stable','sealedShelfStable','needShelf','capacityShelf','loadShelf'),
      _category('Sealed chilled','sealedChilled','needChilled','capacityChilled','loadChilled'),
      _category('Sealed frozen','sealedFrozen','needFrozen','capacityFrozen','loadFrozen'),
      TextFormField(controller:_fields['servicePincodes'],decoration:const InputDecoration(labelText:'Service PIN codes (comma-separated)'),validator:(v)=>(v==null||v.trim().isEmpty)?'Enter at least one service PIN code.':null),
      TextFormField(controller:_notes,maxLines:3,decoration:const InputDecoration(labelText:'Operating / receiving notes (optional)')),
      const SizedBox(height:20),SizedBox(width:double.infinity,child:FilledButton(onPressed:_saving?null:_save,child:_saving?const CircularProgressIndicator():const Text('Save NGO operations'))),
    ])),
  ]));
}
