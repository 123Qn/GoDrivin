import { useEffect, useState } from 'react';
import { Alert, Text, TextInput, TouchableOpacity, View } from 'react-native';
import { useAuth } from '@/context/AuthContext';
import {
  EMPTY_GUEST_PROFILE,
  GuestProfile,
  isValidPhone,
  loadGuestProfile,
  sanitizePhone,
  saveGuestProfile,
  splitName,
} from '@/lib/guestProfile';
export default function DetailCard() {
  const { userInfo } = useAuth();
  const accountId = userInfo?.email;
  const [form, setForm] = useState<GuestProfile>(EMPTY_GUEST_PROFILE);
  const [editing, setEditing] = useState<string[]>([]); 
  useEffect(() => {
    loadGuestProfile(accountId).then((saved) => {
      const google = splitName(userInfo?.name);
      setForm({
        ...saved,
        firstName: saved.firstName || google.firstName,
        lastName: saved.lastName || google.lastName,
      });
      setEditing([]);
    });
  }, [accountId]);
  const save = async () => {
    if (!form.firstName.trim() || !form.lastName.trim()) {
      return Alert.alert('Missing name', 'Please enter your first and last name.');
    }
    if (!isValidPhone(form.phone)) {
      return Alert.alert('Invalid phone', 'Enter a valid phone number, e.g. +61 412 345 678.');
    }
    await saveGuestProfile(accountId, form);
    setEditing([]);
    Alert.alert('Saved', 'Your details have been saved on this device.');
  };
  const row = (label: string, field: keyof GuestProfile) => (
    <View key={field} className="flex-row items-center py-3 border-b border-gray-100">
      <Text className="font-gothic text-sm text-gray-500 w-24">{label}</Text>
      {editing.includes(field) ? (
        <TextInput
          value={form[field]}
          onChangeText={(v) => setForm({ ...form, [field]: field === 'phone' ? sanitizePhone(v) : v })}
          keyboardType={field === 'phone' ? 'phone-pad' : 'default'}
          multiline={field === 'address'}
          autoFocus
          className="flex-1 border border-gray-300 rounded-lg px-2 py-1.5 font-gothic text-sm text-gray-900"
        />
      ) : (
        <>
          <Text className="font-gothic text-sm text-gray-900 flex-1">{form[field] || 'Not set'}</Text>
          <TouchableOpacity onPress={() => setEditing([...editing, field])}>
            <Text className="font-gothic-bold text-sm text-[#12365D]">Change</Text>
          </TouchableOpacity>
        </>
      )}
    </View>
  );
  return (
    <View className="bg-white rounded-2xl mt-4 p-4 shadow-sm">
      <Text className="font-gothic-bold text-sm text-gray-900 mb-2">My details</Text>
      {row('First name', 'firstName')}
      {row('Last name', 'lastName')}
      <View className="flex-row items-center py-3 border-b border-gray-100">
        <Text className="font-gothic text-sm text-gray-500 w-24">Email</Text>
        <Text className="font-gothic text-sm text-gray-900 flex-1">{userInfo?.email ?? '-'}</Text>
      </View>
      {row('Phone', 'phone')}
      {row('Address', 'address')}
      <TouchableOpacity onPress={save} className="self-end bg-[#F4B400] py-2.5 px-8 rounded-3xl mt-4">
        <Text className="font-gothic-bold text-sm text-gray-900">Save</Text>
      </TouchableOpacity>
    </View>
  );
}