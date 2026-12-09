import React, { useCallback, useEffect, useState } from 'react';
import { useAudioPlayer } from 'expo-audio';
import { View, Text, TextInput, TouchableOpacity, StyleSheet, ScrollView, Alert, ActivityIndicator, Image, Modal, Linking } from 'react-native';
import auth from '@react-native-firebase/auth';
import firestore from '@react-native-firebase/firestore';
import * as Location from 'expo-location';
import OpenStreetMapMap from './components/OpenStreetMap';
import * as ImagePicker from 'expo-image-picker';
import * as ImageManipulator from 'expo-image-manipulator';

function getFare(distanceKm) {
  if (!Number.isFinite(distanceKm) || distanceKm < 0) return null;
  if (distanceKm <= 3.8) return 2000;
  if (distanceKm < 6) return 3000;
  if (distanceKm < 7) return 4000;
  if (distanceKm <= 9) return 5000;
  return 8000;
}

function distanceKmBetween(a, b) {
  if (!a || !b) return Infinity;
  const toRad = value => value * Math.PI / 180;
  const dLat = toRad(b[1] - a[1]), dLon = toRad(b[0] - a[0]);
  const value = Math.sin(dLat / 2) ** 2 + Math.cos(toRad(a[1])) * Math.cos(toRad(b[1])) * Math.sin(dLon / 2) ** 2;
  return 6371 * 2 * Math.atan2(Math.sqrt(value), Math.sqrt(1 - value));
}

function openPhoneCall(phone) {
  const value = String(phone || '').replace(/[^0-9+]/g, '');
  if (!value) { Alert.alert('رقم الهاتف غير متوفر'); return; }
  Linking.openURL('tel:' + value).catch(() => Alert.alert('تعذر فتح الاتصال', 'تحقق من إعدادات الهاتف.'));
}

function ChatPanel({ rideId, profile, onClose }) {
  const [messages, setMessages] = useState([]);
  const [draft, setDraft] = useState('');
  const [sending, setSending] = useState(false);
  useEffect(() => {
    if (!rideId) return;
    return firestore().collection('rides').doc(rideId).collection('messages').orderBy('createdAt', 'asc').limit(100)
      .onSnapshot(snapshot => setMessages(snapshot.docs.map(doc => ({ id: doc.id, ...doc.data() }))),
        error => Alert.alert('تعذر تحميل الرسائل', error.message || 'تحقق من الاتصال.'));
  }, [rideId]);
  async function sendMessage() {
    const body = draft.trim();
    if (!body || !rideId || sending) return;
    try {
      setSending(true);
      await firestore().collection('rides').doc(rideId).collection('messages').add({ text: body, senderId: profile.uid, senderName: profile.name || '', createdAt: firestore.FieldValue.serverTimestamp() });
      setDraft('');
    } catch (error) { Alert.alert('تعذر إرسال الرسالة', error.message || 'تحقق من اتصال الإنترنت.'); }
    finally { setSending(false); }
  }
  return <Modal visible transparent animationType="slide" onRequestClose={onClose}><View style={styles.chatBackdrop}><View style={styles.chatPanel}>
    <View style={styles.chatHeader}><Text style={styles.chatTitle}>المحادثة</Text><TouchableOpacity onPress={onClose}><Text style={styles.chatClose}>إغلاق</Text></TouchableOpacity></View>
    <ScrollView style={styles.chatMessages} contentContainerStyle={{paddingVertical:8}}>
      {messages.length === 0 ? <Text style={styles.note}>لا توجد رسائل بعد. ابدأ المحادثة.</Text> : messages.map(message => <View key={message.id} style={[styles.chatBubble, message.senderId === profile.uid ? styles.myChatBubble : styles.otherChatBubble]}><Text style={styles.chatSender}>{message.senderName || 'مستخدم'}</Text><Text style={styles.chatMessageText}>{message.text}</Text></View>)}
    </ScrollView>
    <View style={styles.chatComposer}><TextInput style={styles.chatInput} value={draft} onChangeText={setDraft} placeholder="اكتب رسالتك..." textAlign="right" multiline /><TouchableOpacity style={styles.chatSend} onPress={sendMessage} disabled={sending || !draft.trim()}><Text style={styles.smallButtonText}>{sending ? '...' : 'إرسال'}</Text></TouchableOpacity></View>
  </View></View></Modal>;
}

function isRushTimeActive(settings, date = new Date()) {
  const months = Array.isArray(settings.rushMonths) ? settings.rushMonths : [1,2,3,4,5,6,10,11,12];
  if (!months.includes(date.getMonth() + 1)) return false;
  const toMinutes = value => {
    if (!/^([01]\\d|2[0-3]):[0-5]\\d$/.test(value || '')) return null;
    return Number(value.slice(0, 2)) * 60 + Number(value.slice(3, 5));
  };
  const now = date.getHours() * 60 + date.getMinutes();
  const inPeriod = period => {
    if (!period) return false;
    const start = toMinutes(period.start);
    const end = toMinutes(period.end);
    if (start === null || end === null || start === end) return false;
    return start < end ? now >= start && now < end : now >= start || now < end;
  };
  const dailyPeriods = Array.isArray(settings.rushDailyPeriods) ? settings.rushDailyPeriods : [
    {start: settings.rushStart || '07:00', end: settings.rushEnd || '08:45'},
    {start: '12:30', end: '15:00'}
  ];
  if (dailyPeriods.some(inPeriod)) return true;
  return date.getDay() === 4 && settings.thursdayNightEnabled !== false &&
    inPeriod({start: settings.thursdayNightStart || '17:00', end: settings.thursdayNightEnd || '22:00'});
}

export default function App() {
  const [role, setRole] = useState('passenger');
  const [name, setName] = useState('');
  const [phone, setPhone] = useState('');
  const [car, setCar] = useState('');
  const [carModel, setCarModel] = useState('');
  const [carColor, setCarColor] = useState('');
  const [plate, setPlate] = useState('');
  const [driverPhotoData, setDriverPhotoData] = useState('');
  const [profile, setProfile] = useState(null);
  const [loading, setLoading] = useState(false);
  const [activeRide, setActiveRide] = useState(null);
  const [availableRides, setAvailableRides] = useState([]);
  const [driverActiveRide, setDriverActiveRide] = useState(null);
  const [driverLocationStatus, setDriverLocationStatus] = useState('');
  const [driverCurrentCoordinate, setDriverCurrentCoordinate] = useState(null);
  const [chatVisible, setChatVisible] = useState(false);
  const [rejectedRideIds, setRejectedRideIds] = useState([]);
  const [alertingRideId, setAlertingRideId] = useState(null);
  const alertPlayer = useAudioPlayer(require('./assets/driver-alert.wav'));
  const [selectionTarget, setSelectionTarget] = useState('pickup');
  const [showPassengerMap, setShowPassengerMap] = useState(true);
  const [pickupCoordinate, setPickupCoordinate] = useState(null);
  const [destinationCoordinate, setDestinationCoordinate] = useState(null);
  const [routeInfo, setRouteInfo] = useState(null);
  const [locationSearch, setLocationSearch] = useState('');
  const [searchingLocation, setSearchingLocation] = useState(false);
  const [mapCenterCoordinate, setMapCenterCoordinate] = useState(null);
  const [pricingSettings, setPricingSettings] = useState({
    rushEnabled: true,
    rushMonths: [1,2,3,4,5,6,10,11,12],
    rushDailyPeriods: [{start:'07:00',end:'08:45'},{start:'12:30',end:'15:00'}],
    thursdayNightEnabled: true, thursdayNightStart: '17:00', thursdayNightEnd: '22:00',
    rushSurcharge: 1000
  });
  const handleMapSelect = useCallback((coordinate) => {
    if (selectionTarget === 'pickup') {
      setPickupCoordinate(coordinate);
      setDestinationCoordinate(null);
      setSelectionTarget('destination');
    } else if (selectionTarget === 'destination') {
      setDestinationCoordinate(coordinate);
      setSelectionTarget(null);
    }
  }, [selectionTarget]);
  const handleRouteInfo = useCallback((info) => setRouteInfo(info), []);
  const cancelLocationSelection = useCallback(() => {
    setPickupCoordinate(null);
    setDestinationCoordinate(null);
    setRouteInfo(null);
    setSelectionTarget('pickup');
  }, []);
  const handleCurrentLocation = useCallback((coordinate) => {
    // GPS recenters the map only; the passenger must confirm the pickup with the floating pin.
    setMapCenterCoordinate(coordinate);
  }, []);

  async function searchLocation() {
    const query = locationSearch.trim();
    if (!query) {
      Alert.alert('اكتب المكان', 'اكتب اسم المنطقة أو الشارع الذي تريد البحث عنه.');
      return;
    }
    try {
      setSearchingLocation(true);
      const results = await Location.geocodeAsync(query + ', Karbala, Iraq');
      if (!results || !results.length) {
        Alert.alert('لم نعثر على المكان', 'جرّب كتابة اسم أقرب أوضح للمكان.');
        return;
      }
      const coordinate = [results[0].longitude, results[0].latitude];
      // Search moves the map; it does not confirm a point. The passenger confirms it with the pin.
      setMapCenterCoordinate(coordinate);
    } catch (error) {
      console.log('Location search error:', error);
      Alert.alert('تعذر البحث', 'تحقق من الإنترنت وحاول مرة ثانية.');
    } finally {
      setSearchingLocation(false);
    }
  }
  const routeDistanceKm = routeInfo ? Number(routeInfo.distanceKm) : NaN;
  const baseFare = getFare(routeDistanceKm);
  const rushActive = pricingSettings.rushEnabled && isRushTimeActive(pricingSettings);
  const configuredRushSurcharge = Number(pricingSettings.rushSurcharge);
  const rushSurcharge = rushActive && Number.isFinite(configuredRushSurcharge) ? Math.max(0, configuredRushSurcharge) : 0;
  const fare = baseFare === null ? null : baseFare + rushSurcharge;
  const driverRequestRide = availableRides.find(ride => !rejectedRideIds.includes(ride.id)) || null;

  useEffect(() => {
    let unsubscribeProfile = null;
    const unsubscribeAuth = auth().onAuthStateChanged(user => {
      if (unsubscribeProfile) {
        unsubscribeProfile();
        unsubscribeProfile = null;
      }
      if (!user) { setProfile(null); return; }

      unsubscribeProfile = firestore().collection('users').doc(user.uid).onSnapshot(snap => {
        if (!snap.exists) { setProfile(null); return; }
        const data = { ...snap.data(), uid: user.uid };
        setProfile(data);
        setName(data.name || '');
        setPhone(data.phone || '');
        setRole(data.role || 'passenger');
        setCar(data.car || '');
        setCarModel(data.carModel || '');
        setCarColor(data.carColor || '');
        setPlate(data.plate || '');
      }, error => {
        console.log('Profile listener error:', error);
        Alert.alert('تعذر تحميل الحساب', 'تحقق من اتصال الإنترنت وقواعد قاعدة البيانات.');
      });
    });

    return () => {
      unsubscribeAuth();
      if (unsubscribeProfile) unsubscribeProfile();
    };
  }, []);

  useEffect(() => {
    if (!profile || profile.role !== 'passenger') return;
    const unsubscribe = firestore().collection('settings').doc('pricing').onSnapshot(snapshot => {
      if (snapshot.exists) {
        const data = snapshot.data() || {};
        setPricingSettings({
          rushEnabled: data.rushEnabled !== false,
          rushMonths: Array.isArray(data.rushMonths) ? data.rushMonths : [1,2,3,4,5,6,10,11,12],
          rushDailyPeriods: Array.isArray(data.rushDailyPeriods) ? data.rushDailyPeriods : [
            {start:'07:00',end:'08:45'},{start:'12:30',end:'15:00'}
          ],
          thursdayNightEnabled: data.thursdayNightEnabled !== false,
          thursdayNightStart: data.thursdayNightStart || '17:00',
          thursdayNightEnd: data.thursdayNightEnd || '22:00',
          rushSurcharge: Number.isFinite(Number(data.rushSurcharge)) ? Number(data.rushSurcharge) : 1000
        });
      }
    }, error => console.log('Pricing settings listener:', error));
    return unsubscribe;
  }, [profile && profile.uid, profile && profile.role]);

  useEffect(() => {
    if (!profile || profile.role !== 'passenger') return;
    const unsubscribe = firestore().collection('rides').where('passengerId', '==', profile.uid).limit(15)
      .onSnapshot(snapshot => {
        const rides = snapshot.docs.map(doc => ({ id: doc.id, ...doc.data() }));
        const current = rides.find(item => item.status === 'searching' || item.status === 'accepted');
        setActiveRide(current || null);
      }, error => console.log('Passenger rides listener:', error));
    return unsubscribe;
  }, [profile && profile.uid, profile && profile.role]);

  useEffect(() => {
    if (!profile || profile.role !== 'driver' || profile.status !== 'active' || !profile.isAvailable || driverActiveRide) {
      setAvailableRides([]);
      setAlertingRideId(null);
      return;
    }
    let firstSnapshot = true;
    let knownRideIds = new Set();
    const unsubscribe = firestore().collection('rides').where('status', '==', 'searching').limit(20)
      .onSnapshot(snapshot => {
        const rides = snapshot.docs.map(doc => ({ id: doc.id, ...doc.data() }));
        const newRide = firstSnapshot
          ? rides.find(ride => !rejectedRideIds.includes(ride.id))
          : rides.find(ride => !knownRideIds.has(ride.id) && !rejectedRideIds.includes(ride.id));
        firstSnapshot = false;
        knownRideIds = new Set(rides.map(ride => ride.id));
        setAvailableRides(rides);
        if (newRide) setAlertingRideId(current => current || newRide.id);
      }, error => { console.log('Driver rides listener:', error); Alert.alert('خطأ في تحميل الطلبات', (error.code ? error.code + '\\n' : '') + (error.message || 'تحقق من اتصال الإنترنت وقواعد Firestore.')); });
    return unsubscribe;
  }, [profile && profile.uid, profile && profile.role, profile && profile.status, profile && profile.isAvailable, driverActiveRide && driverActiveRide.id, rejectedRideIds]);

  useEffect(() => {
    if (!profile || profile.role !== 'driver' || profile.status !== 'active') {
      setDriverActiveRide(null);
      return;
    }
    const unsubscribe = firestore().collection('rides')
      .where('driverId', '==', profile.uid)
      .where('status', '==', 'accepted')
      .limit(1)
      .onSnapshot(snapshot => {
        const ride = snapshot.docs[0] ? { id: snapshot.docs[0].id, ...snapshot.docs[0].data() } : null;
        setDriverActiveRide(ride);
      }, error => console.log('Driver active ride listener:', error));
    return unsubscribe;
  }, [profile && profile.uid, profile && profile.role, profile && profile.status]);

  useEffect(() => {
    const shouldPlay = !!(profile && profile.role === 'driver' && profile.status === 'active' && profile.isAvailable && !driverActiveRide && alertingRideId);
    if (shouldPlay) {
      alertPlayer.loop = true;
      alertPlayer.volume = 1;
      alertPlayer.play();
    } else {
      alertPlayer.pause();
      alertPlayer.seekTo(0).catch(error => console.log('Alert sound reset:', error));
    }
    return () => { alertPlayer.pause(); };
  }, [alertingRideId, profile && profile.role, profile && profile.status, profile && profile.isAvailable, driverActiveRide && driverActiveRide.id, alertPlayer]);

  useEffect(() => {
    if (!driverActiveRide || !profile || profile.role !== 'driver') {
      setDriverLocationStatus('');
      return;
    }
    let subscription = null;
    let cancelled = false;
    async function startLocationSharing() {
      try {
        setDriverLocationStatus('جارٍ تشغيل مشاركة الموقع...');
        const permission = await Location.requestForegroundPermissionsAsync();
        if (!permission.granted) {
          setDriverLocationStatus('اسمح للتطبيق باستخدام الموقع حتى يظهر مكانك للراكب.');
          return;
        }
        if (cancelled) return;
        subscription = await Location.watchPositionAsync({
          accuracy: Location.Accuracy.Balanced,
          timeInterval: 7000,
          distanceInterval: 10
        }, async position => {
          if (cancelled) return;
          const latitude = position.coords.latitude;
          const longitude = position.coords.longitude;
          const currentCoordinate = [longitude, latitude];
          setDriverCurrentCoordinate(currentCoordinate);
          if (driverActiveRide.pickupCoordinate && !driverActiveRide.driverArrived && distanceKmBetween(currentCoordinate, driverActiveRide.pickupCoordinate) <= 0.08) {
            try { await firestore().collection('rides').doc(driverActiveRide.id).update({ driverArrived: true, driverArrivedAt: firestore.FieldValue.serverTimestamp() }); }
            catch (arrivalError) { console.log('Driver arrival update error:', arrivalError); }
          }
          try {
            await firestore().collection('rides').doc(driverActiveRide.id).update({
              driverLocation: { latitude, longitude },
              driverLocationUpdatedAt: firestore.FieldValue.serverTimestamp()
            });
            if (!cancelled) setDriverLocationStatus('موقعك يُرسل للراكب أثناء المشوار.');
          } catch (error) {
            console.log('Driver location update error:', error);
            if (!cancelled) setDriverLocationStatus('تعذر إرسال الموقع. تحقق من اتصال الإنترنت.');
          }
        });
        if (!cancelled) setDriverLocationStatus('مشاركة الموقع مفعّلة للراكب.');
        else if (subscription) subscription.remove();
      } catch (error) {
        console.log('Driver location tracking error:', error);
        if (!cancelled) setDriverLocationStatus('تعذر تشغيل مشاركة الموقع.');
      }
    }
    startLocationSharing();
    return () => {
      cancelled = true;
      if (subscription) subscription.remove();
    };
  }, [driverActiveRide && driverActiveRide.id, profile && profile.uid, profile && profile.role]);

  async function chooseDriverPhoto() {
    try {
      const permission = await ImagePicker.requestMediaLibraryPermissionsAsync();
      if (!permission.granted) {
        Alert.alert('إذن الصور مطلوب', 'اسمح للتطبيق بالوصول إلى الصور حتى تختار صورتك الشخصية.');
        return;
      }
      const result = await ImagePicker.launchImageLibraryAsync({
        mediaTypes: ['images'], allowsEditing: true, aspect: [1, 1], quality: 0.7
      });
      if (result.canceled || !result.assets || !result.assets[0]) return;
      const resized = await ImageManipulator.manipulateAsync(
        result.assets[0].uri, [{ resize: { width: 480, height: 480 } }],
        { compress: 0.55, format: ImageManipulator.SaveFormat.JPEG, base64: true }
      );
      if (!resized.base64) { Alert.alert('تعذر تجهيز الصورة', 'اختَر صورة أخرى وحاول مجدداً.'); return; }
      const photoData = 'data:image/jpeg;base64,' + resized.base64;
      if (photoData.length > 700000) { Alert.alert('الصورة كبيرة', 'اختَر صورة أصغر حجماً حتى نتمكن من حفظها.'); return; }
      setDriverPhotoData(photoData);
      if (profile && profile.role === 'driver') {
        await firestore().collection('users').doc(profile.uid).update({ profilePhotoData: photoData });
        Alert.alert('تم تحديث الصورة', 'تم حفظ صورتك الشخصية بنجاح.');
      }
    } catch (error) {
      console.log('Driver photo selection error:', error);
      Alert.alert('تعذر تحديث الصورة', error.message || 'تحقق من اتصال الإنترنت وحاول مرة أخرى.');
    }
  }

  async function finishRegistration() {
    if (!name.trim() || !phone.trim()) { Alert.alert('تنبيه', 'اكتب الاسم ورقم الهاتف.'); return; }
    if (role === 'driver' && (!car.trim() || !carModel.trim() || !carColor.trim() || !plate.trim() || !driverPhotoData)) { Alert.alert('تنبيه', 'أكمل معلومات السيارة واختر صورتك الشخصية.'); return; }
    try {
      setLoading(true);
      let user = auth().currentUser;
      if (user && !user.isAnonymous) { await auth().signOut(); user = null; }
      if (!user) user = (await auth().signInAnonymously()).user;
      const data = { uid: user.uid, role: role, name: name.trim(), phone: phone.trim(),
        car: role === 'driver' ? car.trim() : '', carModel: role === 'driver' ? carModel.trim() : '',
        carColor: role === 'driver' ? carColor.trim() : '', plate: role === 'driver' ? plate.trim() : '',
        profilePhotoData: role === 'driver' ? driverPhotoData : '',
        status: role === 'driver' ? 'pending' : 'active', isAvailable: false,
        createdAt: firestore.FieldValue.serverTimestamp() };
      await firestore().collection('users').doc(user.uid).set(data);
      setProfile({ ...data, createdAt: new Date().toISOString() });
      Alert.alert('تم إنهاء التسجيل', role === 'driver' ? 'تم إرسال بياناتك للإدارة. انتظر موافقة المدير قبل استقبال الطلبات.' : 'تم إنشاء حسابك بنجاح. يمكنك طلب مشوار الآن.');
    } catch (error) { console.log('Registration error:', error); Alert.alert('تعذر إنهاء التسجيل', error.message || 'تحقق من إعدادات Firebase وقاعدة البيانات.'); }
    finally { setLoading(false); }
  }

  async function requestRide() {
    if (!pickupCoordinate || !destinationCoordinate) {
      Alert.alert('حدد المواقع أولاً', 'يرجى تحديد موقع الانطلاق والوجهة على الخريطة قبل إرسال طلب التكسي.');
      return;
    }
    if (fare === null) {
      Alert.alert('احسب المسافة أولاً', 'حدد موقع الانطلاق والوجهة وانتظر حساب مسافة الطريق.');
      return;
    }
    if (activeRide) { Alert.alert('لديك طلب قائم', 'انتظر إكمال أو إلغاء طلبك الحالي أولاً.'); return; }
    try {
      setLoading(true);
      await firestore().collection('rides').add({ passengerId: profile.uid, passengerName: profile.name, passengerPhone: profile.phone,
        from: pickupCoordinate.join(', '), to: destinationCoordinate.join(', '), fare: fare,
        pickupCoordinate: pickupCoordinate || null,
        destinationCoordinate: destinationCoordinate || null,
        routeDistanceKm: Number.isFinite(routeDistanceKm) ? routeDistanceKm : null,
        routeDurationMinutes: routeInfo ? routeInfo.durationMinutes : null,
        baseFare: baseFare,
        rushSurcharge: rushSurcharge,
        rushActive: rushActive,
        status: 'searching', driverId: null, createdAt: firestore.FieldValue.serverTimestamp() });
      Alert.alert('تم إرسال الطلب', 'سيظهر طلبك للسائقين المعتمدين والمتاحين.');
    } catch (error) { console.log('Request ride error:', error); Alert.alert('تعذر إرسال الطلب', error.message || 'تحقق من اتصال الإنترنت.'); }
    finally { setLoading(false); }
  }

  function confirmCancelRide() {
    if (!activeRide || activeRide.status !== 'searching') return;
    Alert.alert('إلغاء الطلب', 'هل تريد إلغاء طلب التكسي؟', [
      { text: 'رجوع', style: 'cancel' },
      { text: 'نعم، إلغاء الطلب', style: 'destructive', onPress: async () => {
        try {
          setLoading(true);
          await firestore().collection('rides').doc(activeRide.id).update({
            status: 'cancelled',
            cancelledAt: firestore.FieldValue.serverTimestamp()
          });
          Alert.alert('تم إلغاء الطلب', 'يمكنك طلب تكسي جديد متى شئت.');
        } catch (error) {
          console.log('Cancel ride error:', error);
          Alert.alert('تعذر إلغاء الطلب', 'ربما قبِل السائق الطلب في هذه اللحظة. حدّث الشاشة وحاول مجدداً.');
        } finally {
          setLoading(false);
        }
      }}
    ]);
  }

  async function acceptRide(ride) {
    setAlertingRideId(null);
    try {
      setLoading(true);
      const rideRef = firestore().collection('rides').doc(ride.id);
      const userRef = firestore().collection('users').doc(profile.uid);
      await firestore().runTransaction(async transaction => {
        const rideSnapshot = await transaction.get(rideRef);
        const userSnapshot = await transaction.get(userRef);
        if (!rideSnapshot.exists || rideSnapshot.data().status !== 'searching') {
          throw new Error('هذا الطلب لم يعد متاحاً.');
        }
        if (!userSnapshot.exists || userSnapshot.data().role !== 'driver' ||
            userSnapshot.data().status !== 'active' || userSnapshot.data().isAvailable !== true) {
          throw new Error('حساب السائق غير مؤهل لاستقبال الطلبات.');
        }
        if (userSnapshot.data().activeRideId) {
          throw new Error('لديك مشوار آخر لم يكتمل بعد.');
        }
        transaction.update(userRef, { activeRideId: ride.id });
        transaction.update(rideRef, {
          status: 'accepted', driverId: profile.uid,
          driverName: profile.name, driverPhone: profile.phone, driverCar: profile.car, driverCarModel: profile.carModel,
          driverCarColor: profile.carColor, driverPlate: profile.plate,
          driverPhotoData: profile.profilePhotoData || '', acceptedAt: firestore.FieldValue.serverTimestamp()
        });
      });
      Alert.alert('تم قبول الطلب', 'تم إسناد المشوار إلى حسابك.');
    } catch (error) {
      console.log('Accept ride error:', error);
      Alert.alert('لم يتم قبول الطلب', error.message || 'قد يكون سائق آخر قبله بالفعل، أو لديك مشوار آخر غير مكتمل.');
    } finally { setLoading(false); }
  }

  function rejectRide(ride) {
    setRejectedRideIds(current => current.includes(ride.id) ? current : [...current, ride.id]);
    const nextRide = availableRides.find(item => item.id !== ride.id && !rejectedRideIds.includes(item.id));
    setAlertingRideId(nextRide ? nextRide.id : null);
  }

  function confirmFinishRide() {
    if (!driverActiveRide) return;
    Alert.alert('إنهاء المشوار', 'هل تؤكد أن المشوار اكتمل؟', [
      { text: 'رجوع', style: 'cancel' },
      { text: 'إنهاء المشوار', onPress: async () => {
        try {
          setLoading(true);
          const rideRef = firestore().collection('rides').doc(driverActiveRide.id);
          const userRef = firestore().collection('users').doc(profile.uid);
          await firestore().runTransaction(async transaction => {
            const rideSnapshot = await transaction.get(rideRef);
            const userSnapshot = await transaction.get(userRef);
            if (!rideSnapshot.exists || rideSnapshot.data().status !== 'accepted' ||
                rideSnapshot.data().driverId !== profile.uid) {
              throw new Error('هذا المشوار لم يعد مرتبطاً بحسابك.');
            }
            if (!userSnapshot.exists || userSnapshot.data().activeRideId !== driverActiveRide.id) {
              throw new Error('تعذر التحقق من المشوار الحالي في حساب السائق.');
            }
            transaction.update(rideRef, {
              status: 'completed',
              completedAt: firestore.FieldValue.serverTimestamp()
            });
            transaction.update(userRef, { activeRideId: null });
          });
          Alert.alert('تم إنهاء المشوار', 'يمكنك الآن استقبال طلب جديد.');
        } catch (error) {
          console.log('Finish ride error:', error);
          Alert.alert('تعذر إنهاء المشوار', error.message || 'تحقق من اتصال الإنترنت أو صلاحيات قاعدة البيانات.');
        } finally {
          setLoading(false);
        }
      }}
    ]);
  }

  async function toggleAvailability() {
    const next = !profile.isAvailable;
    try {
      setLoading(true);
      await firestore().collection('users').doc(profile.uid).update({ isAvailable: next });
      setProfile({ ...profile, isAvailable: next });
    } catch (error) { Alert.alert('تعذر تغيير الحالة', error.message || 'حاول مرة أخرى.'); }
    finally { setLoading(false); }
  }

  if (!profile) {
    return <ScrollView contentContainerStyle={styles.container}>
      <Text style={styles.logo}>🚕</Text><Text style={styles.title}>تكسي الأصدقاء</Text><Text style={styles.subtitle}>مشوارك بأمان وراحة</Text>
      <Text style={styles.sectionTitle}>اختر نوع الحساب</Text>
      <View style={styles.row}>
        <TouchableOpacity style={[styles.roleButton, role === 'passenger' && styles.activeRole]} onPress={() => setRole('passenger')}><Text style={styles.buttonText}>راكب</Text></TouchableOpacity>
        <TouchableOpacity style={[styles.roleButton, role === 'driver' && styles.activeRole]} onPress={() => setRole('driver')}><Text style={styles.buttonText}>سائق</Text></TouchableOpacity>
      </View>
      <Text style={styles.inputLabel}>الاسم الكامل</Text><TextInput style={styles.input} placeholder="اكتب الاسم الكامل" value={name} onChangeText={setName} textAlign="right" />
      <Text style={styles.inputLabel}>رقم الهاتف</Text><TextInput style={styles.input} placeholder="07XXXXXXXXX" value={phone} onChangeText={setPhone} keyboardType="phone-pad" textAlign="right" />
      {role === 'driver' && <><Text style={styles.inputLabel}>الصورة الشخصية للسائق</Text>
        <TouchableOpacity style={styles.photoButton} onPress={chooseDriverPhoto} disabled={loading}><Text style={styles.photoButtonText}>{driverPhotoData ? 'تغيير الصورة الشخصية' : 'اختيار الصورة الشخصية'}</Text></TouchableOpacity>
        {driverPhotoData ? <Image source={{ uri: driverPhotoData }} style={styles.profilePhotoPreview} /> : <Text style={styles.note}>اختَر صورة واضحة لوجه السائق.</Text>}
        <Text style={styles.inputLabel}>اسم السيارة / النوع</Text><TextInput style={styles.input} placeholder="مثال: تويوتا كامري" value={car} onChangeText={setCar} textAlign="right" />
        <Text style={styles.inputLabel}>موديل السيارة</Text><TextInput style={styles.input} placeholder="مثال: 2022" value={carModel} onChangeText={setCarModel} textAlign="right" />
        <Text style={styles.inputLabel}>لون السيارة</Text><TextInput style={styles.input} placeholder="مثال: أبيض" value={carColor} onChangeText={setCarColor} textAlign="right" />
        <Text style={styles.inputLabel}>رقم لوحة السيارة</Text><TextInput style={styles.input} placeholder="اكتب رقم اللوحة" value={plate} onChangeText={setPlate} textAlign="right" /></>}
      <TouchableOpacity style={styles.mainButton} onPress={finishRegistration} disabled={loading}>{loading ? <ActivityIndicator color="#fff" /> : <Text style={styles.buttonText}>إنهاء التسجيل</Text>}</TouchableOpacity>
      <Text style={styles.note}>لا يتم إرسال رمز SMS. أدخل رقمك الصحيح حتى يتمكن الراكب والسائق من التواصل.</Text>
    </ScrollView>;
  }

  if (profile.status === 'blocked') {
    return <View style={styles.blockedScreen}><Text style={styles.title}>تكسي الأصدقاء</Text><Text style={styles.sectionTitle}>حسابك موقوف. راجع الإدارة.</Text></View>;
  }

  if (profile.role === 'passenger' && !showPassengerMap) {
    return <ScrollView contentContainerStyle={styles.container}>
      <Text style={styles.logo}>🚕</Text>
      <Text style={styles.title}>تكسي الأصدقاء</Text>
      <Text style={styles.subtitle}>أهلاً {profile.name}</Text>
      <Text style={styles.sectionTitle}>حساب الراكب</Text>
      <Text style={styles.info}>الاسم: {profile.name}</Text>
      <Text style={styles.info}>رقم الهاتف: {profile.phone}</Text>
      {activeRide ? <Text style={styles.note}>لديك طلب تكسي قائم حالياً.</Text> : null}
      <TouchableOpacity style={styles.mainButton} onPress={() => setShowPassengerMap(true)}>
        <Text style={styles.buttonText}>{activeRide ? 'العودة إلى الخريطة' : 'اختيار مشوار على الخريطة'}</Text>
      </TouchableOpacity>
    </ScrollView>;
  }

  if (profile.role === 'passenger') {
    return <View style={styles.mapScreen}>
      <OpenStreetMapMap selectionTarget={selectionTarget} pickupCoordinate={pickupCoordinate} destinationCoordinate={destinationCoordinate} mapCenterCoordinate={mapCenterCoordinate}
        driverCoordinate={activeRide && activeRide.driverLocation ? [activeRide.driverLocation.longitude, activeRide.driverLocation.latitude] : null}
        onMapSelect={handleMapSelect} onRouteInfo={handleRouteInfo} onCurrentLocation={handleCurrentLocation} />
      <View style={styles.mapTopPanel}>
        <View style={styles.mapActionsRow}>
          <TouchableOpacity style={styles.mapActionButton} onPress={() => setShowPassengerMap(false)}>
            <Text style={styles.mapActionText}>رجوع للحساب</Text>
          </TouchableOpacity>
          <TouchableOpacity style={[styles.mapActionButton, styles.mapCancelButton]} onPress={cancelLocationSelection}>
            <Text style={styles.mapActionText}>تراجع / إلغاء</Text>
          </TouchableOpacity>
        </View>
        <TextInput
          style={styles.searchInput}
          value={locationSearch}
          onChangeText={setLocationSearch}
          placeholder="ابحث عن مكان أو شارع في كربلاء"
          placeholderTextColor="#777"
          textAlign="right"
          returnKeyType="search"
          onSubmitEditing={searchLocation}
        />
        <TouchableOpacity style={styles.searchButton} onPress={searchLocation} disabled={searchingLocation}>
          {searchingLocation ? <ActivityIndicator color="#fff" /> : <Text style={styles.buttonText}>بحث</Text>}
        </TouchableOpacity>
        <Text style={styles.mapHint}>{selectionTarget === 'pickup' ? 'تحديد نقطة الانطلاق' : selectionTarget === 'destination' ? 'تحديد نقطة الوصول' : 'تم تحديد نقطتي الانطلاق والوصول'}</Text>
      </View>
      {(activeRide || (selectionTarget === null && pickupCoordinate && destinationCoordinate)) ? <View style={styles.mapBottomPanel}>
        {!activeRide ? <>
          {routeInfo ? <Text style={styles.fareText}>المسافة: {routeInfo.distanceKm} كم</Text> : <Text style={styles.note}>جارٍ حساب مسافة الطريق...</Text>}
          {fare !== null ? <><Text style={styles.fareText}>الأجرة: {fare.toLocaleString('en-US')} دينار</Text>{rushActive ? <Text style={styles.note}>تشمل زيادة وقت الزحام: {rushSurcharge.toLocaleString('en-US')} دينار</Text> : null}</> : <Text style={styles.note}>جارٍ حساب الأجرة حسب مسافة الطريق...</Text>}
        </> : null}
        {activeRide ? <View>
          <Text style={styles.fareText}>{activeRide.status === 'accepted' ? 'تم قبول طلبك' : 'طلبك قيد البحث عن سائق'}</Text>
          {activeRide.status === 'accepted' && <>
            {activeRide.driverArrived ? <Text style={styles.arrivalNotice}>وصل السائق إلى نقطة الانطلاق</Text> : <Text style={styles.note}>السائق في الطريق إليك...</Text>}
            {activeRide.driverPhotoData ? <Image source={{ uri: activeRide.driverPhotoData }} style={styles.driverPhoto} /> : null}
            <Text style={styles.info}>السائق: {activeRide.driverName}</Text><Text style={styles.info}>الهاتف: {activeRide.driverPhone}</Text>
            <Text style={styles.info}>السيارة: {activeRide.driverCar} - {activeRide.driverCarModel}</Text><Text style={styles.info}>اللون: {activeRide.driverCarColor}</Text><Text style={styles.info}>اللوحة: {activeRide.driverPlate}</Text>
            <View style={styles.contactRow}><TouchableOpacity style={styles.contactButton} onPress={() => setChatVisible(true)}><Text style={styles.smallButtonText}>مراسلة</Text></TouchableOpacity><TouchableOpacity style={styles.contactButton} onPress={() => openPhoneCall(activeRide.driverPhone)}><Text style={styles.smallButtonText}>اتصال</Text></TouchableOpacity></View>
          </>}
          {activeRide.status === 'searching' && <TouchableOpacity style={[styles.mainButton, styles.mapRequestButton, {backgroundColor:'#b83232'}]} onPress={confirmCancelRide} disabled={loading}><Text style={styles.buttonText}>إلغاء طلب التكسي</Text></TouchableOpacity>}
        </View> : <TouchableOpacity style={[styles.mainButton, styles.mapRequestButton]} onPress={requestRide} disabled={loading || fare === null}>
            {loading ? <ActivityIndicator color="#fff" /> : <Text style={styles.buttonText}>اطلب التكسي</Text>}
          </TouchableOpacity>}
      </View> : null}
      {activeRide && activeRide.status === 'accepted' && chatVisible ? <ChatPanel rideId={activeRide.id} profile={profile} onClose={() => setChatVisible(false)} /> : null}
    </View>;
  }

  if (profile.role === 'driver' && profile.status === 'active') {
    const mapRide = driverActiveRide || driverRequestRide;
    return <View style={styles.mapScreen}>
      <OpenStreetMapMap selectionTarget={null}
        pickupCoordinate={mapRide && mapRide.pickupCoordinate ? mapRide.pickupCoordinate : null}
        destinationCoordinate={mapRide && mapRide.destinationCoordinate ? mapRide.destinationCoordinate : null}
        driverCoordinate={driverCurrentCoordinate}
        routeStartCoordinate={driverActiveRide ? driverCurrentCoordinate : null}
        routeEndCoordinate={driverActiveRide && driverActiveRide.pickupCoordinate ? driverActiveRide.pickupCoordinate : null} />
      <View style={styles.driverMapTop}>
        <Text style={styles.driverMapTitle}>تكسي الأصدقاء - السائق</Text>
        <Text style={styles.driverMapSubtitle}>أهلاً {profile.name}</Text>
        <TouchableOpacity style={[styles.driverAvailabilityButton, profile.isAvailable && styles.availableButton]} onPress={toggleAvailability} disabled={loading}>
          <Text style={styles.smallButtonText}>{profile.isAvailable ? 'إيقاف استقبال الطلبات' : 'تفعيل استقبال الطلبات'}</Text>
        </TouchableOpacity>
      </View>
      <View style={styles.driverMapBottom}>
        {driverActiveRide ? <>
          <Text style={styles.driverRequestTitle}>المشوار الحالي</Text>
          <Text style={styles.driverRequestInfo}>الراكب: {driverActiveRide.passengerName} | {driverActiveRide.passengerPhone}</Text>
          <Text style={styles.driverRequestInfo}>من: {driverActiveRide.from}</Text>
          <Text style={styles.driverRequestInfo}>إلى: {driverActiveRide.to}</Text>
          <Text style={styles.driverRequestInfo}>الأجرة: {driverActiveRide.fare} دينار</Text>
          <View style={styles.contactRow}><TouchableOpacity style={styles.contactButton} onPress={() => setChatVisible(true)}><Text style={styles.smallButtonText}>مراسلة الراكب</Text></TouchableOpacity><TouchableOpacity style={styles.contactButton} onPress={() => openPhoneCall(driverActiveRide.passengerPhone)}><Text style={styles.smallButtonText}>اتصال بالراكب</Text></TouchableOpacity></View>
          <TouchableOpacity style={styles.driverFinishButton} onPress={confirmFinishRide} disabled={loading}><Text style={styles.smallButtonText}>إنهاء المشوار</Text></TouchableOpacity>
          {!!driverLocationStatus && <Text style={styles.driverMapHint}>{driverLocationStatus}</Text>}
        </> : driverRequestRide ? <>
          <Text style={styles.driverRequestTitle}>طلب جديد من راكب</Text>
          <Text style={styles.driverRequestInfo}>الراكب: {driverRequestRide.passengerName} | {driverRequestRide.passengerPhone}</Text>
          <Text style={styles.driverRequestInfo}>من: {driverRequestRide.from}</Text>
          <Text style={styles.driverRequestInfo}>إلى: {driverRequestRide.to}</Text>
          <Text style={styles.driverRequestFare}>الأجرة: {driverRequestRide.fare} دينار</Text>
          <View style={styles.driverDecisionRow}>
            <TouchableOpacity style={[styles.driverDecisionButton, styles.driverAcceptButton]} onPress={() => acceptRide(driverRequestRide)} disabled={loading}><Text style={styles.smallButtonText}>قبول</Text></TouchableOpacity>
            <TouchableOpacity style={[styles.driverDecisionButton, styles.driverRejectButton]} onPress={() => rejectRide(driverRequestRide)} disabled={loading}><Text style={styles.smallButtonText}>رفض</Text></TouchableOpacity>
          </View>
          {availableRides.filter(ride => !rejectedRideIds.includes(ride.id)).length > 1 ? <Text style={styles.driverMapHint}>توجد طلبات أخرى بانتظارك.</Text> : null}
        </> : <Text style={styles.driverRequestTitle}>{profile.isAvailable ? 'بانتظار طلبات الركاب...' : 'فعّل استقبال الطلبات حتى تصلك المشاوير.'}</Text>}
      </View>
      {driverActiveRide && chatVisible ? <ChatPanel rideId={driverActiveRide.id} profile={profile} onClose={() => setChatVisible(false)} /> : null}
    </View>;
  }

  return <ScrollView contentContainerStyle={styles.container}>
    <Text style={styles.logo}>🚕</Text><Text style={styles.title}>تكسي الأصدقاء</Text><Text style={styles.subtitle}>أهلاً {profile.name}</Text>
    {profile.status === 'blocked' ? <Text style={styles.sectionTitle}>حسابك موقوف. راجع الإدارة.</Text>
      : profile.role === 'driver' && profile.status === 'pending' ? <><Text style={styles.sectionTitle}>طلبك بانتظار موافقة الإدارة</Text>
        <Text style={styles.note}>لن تستقبل طلبات الركاب قبل موافقة المدير.</Text>
        {profile.profilePhotoData ? <Image source={{ uri: profile.profilePhotoData }} style={styles.driverPhoto} /> : <Text style={styles.note}>أضف صورتك الشخصية حتى تتمكن الإدارة من مراجعة طلبك.</Text>}
        <TouchableOpacity style={styles.photoButton} onPress={chooseDriverPhoto} disabled={loading}><Text style={styles.photoButtonText}>{profile.profilePhotoData ? 'تغيير الصورة الشخصية' : 'إضافة الصورة الشخصية'}</Text></TouchableOpacity></>
      : <><Text style={styles.sectionTitle}>حساب السائق</Text>{profile.profilePhotoData ? <Image source={{ uri: profile.profilePhotoData }} style={styles.driverPhoto} /> : <Text style={styles.note}>أضف صورتك الشخصية.</Text>}
        <TouchableOpacity style={styles.photoButton} onPress={chooseDriverPhoto} disabled={loading}><Text style={styles.photoButtonText}>{profile.profilePhotoData ? 'تغيير الصورة الشخصية' : 'إضافة الصورة الشخصية'}</Text></TouchableOpacity>
        {!!driverLocationStatus && <Text style={styles.note}>{driverLocationStatus}</Text>}<Text style={styles.info}>رقم الهاتف: {profile.phone}</Text>
        <Text style={styles.info}>السيارة: {profile.car} - {profile.carModel}</Text><Text style={styles.info}>اللون: {profile.carColor}</Text><Text style={styles.info}>اللوحة: {profile.plate}</Text>
        <TouchableOpacity style={[styles.mainButton, profile.isAvailable && styles.availableButton]} onPress={toggleAvailability} disabled={loading}>{loading ? <ActivityIndicator color="#fff" /> : <Text style={styles.buttonText}>{profile.isAvailable ? 'إيقاف استقبال الطلبات' : 'تفعيل استقبال الطلبات'}</Text>}</TouchableOpacity>
        {driverActiveRide ? <View style={styles.rideCard}>
          <Text style={styles.sectionTitle}>المشوار الحالي</Text>
          <Text style={styles.info}>الراكب: {driverActiveRide.passengerName}</Text>
          <Text style={styles.info}>الهاتف: {driverActiveRide.passengerPhone}</Text>
          <Text style={styles.info}>من: {driverActiveRide.from}</Text>
          <Text style={styles.info}>إلى: {driverActiveRide.to}</Text>
          <Text style={styles.info}>الأجرة: {driverActiveRide.fare} دينار</Text>
          <TouchableOpacity style={styles.mainButton} onPress={confirmFinishRide} disabled={loading}>
            <Text style={styles.buttonText}>إنهاء المشوار</Text>
          </TouchableOpacity>
        </View> : <>
          <Text style={styles.sectionTitle}>طلبات الركاب المتاحة ({availableRides.length})</Text>
          {availableRides.length === 0 ? <Text style={styles.note}>لا توجد طلبات حالياً.</Text> : availableRides.map(ride => <View key={ride.id} style={styles.rideCard}>
            <Text style={styles.info}>الراكب: {ride.passengerName}</Text><Text style={styles.info}>الهاتف: {ride.passengerPhone}</Text><Text style={styles.info}>من: {ride.from}</Text>
            <Text style={styles.info}>إلى: {ride.to}</Text><Text style={styles.info}>الأجرة: {ride.fare} دينار</Text>
            <TouchableOpacity style={styles.mainButton} onPress={() => acceptRide(ride)} disabled={loading}><Text style={styles.buttonText}>قبول الطلب</Text></TouchableOpacity></View>)}
        </>}</>}
  </ScrollView>;
}

const styles = StyleSheet.create({
  container: { flexGrow: 1, backgroundColor: '#f5f7f5', alignItems: 'center', padding: 22, paddingTop: 55 },
  blockedScreen: { flex: 1, alignItems: 'center', justifyContent: 'center', padding: 24, backgroundColor: '#f5f7f5' },
  mapScreen: { flex: 1, width: '100%', backgroundColor: '#e6eee8' },
  mapTopPanel: { position: 'absolute', top: 12, left: 12, right: 12, backgroundColor: 'rgba(255,255,255,0.96)', borderRadius: 14, padding: 9, elevation: 20, zIndex: 20 },
  mapActionsRow: { width: '100%', flexDirection: 'row', gap: 6, marginBottom: 4 },
  mapActionButton: { flex: 1, backgroundColor: '#168447', paddingVertical: 7, paddingHorizontal: 6, borderRadius: 8, alignItems: 'center' },
  mapCancelButton: { backgroundColor: '#8b35c9' },
  mapActionText: { color: '#fff', fontWeight: 'bold', fontSize: 12 },
  mapTitle: { textAlign: 'center', fontSize: 22, fontWeight: 'bold', color: '#168447' },
  mapSubtitle: { textAlign: 'center', color: '#444', marginTop: 4, marginBottom: 8 },
  searchInput: { width: '100%', backgroundColor: '#fff', borderWidth: 1, borderColor: '#168447', borderRadius: 8, paddingHorizontal: 10, paddingVertical: 7, marginTop: 7, fontSize: 14 },
  searchButton: { backgroundColor: '#168447', borderRadius: 8, paddingVertical: 6, paddingHorizontal: 10, alignItems: 'center', marginTop: 5 },
  mapHint: { textAlign: 'center', color: '#555', fontSize: 12, marginTop: 5 },
  mapBottomPanel: { position: 'absolute', bottom: 76, left: 12, right: 12, backgroundColor: 'rgba(255,255,255,0.97)', borderRadius: 12, padding: 10, elevation: 24, maxHeight: '45%', zIndex: 30 },
  mapRequestButton: { paddingVertical: 10, marginTop: 7, borderRadius: 8 },
  arrivalNotice: { textAlign: 'center', color: '#168447', fontWeight: 'bold', fontSize: 16, marginVertical: 7 },
  contactRow: { flexDirection: 'row', gap: 8, marginTop: 8 },
  contactButton: { flex: 1, backgroundColor: '#2375c9', paddingVertical: 8, borderRadius: 8, alignItems: 'center' },
  chatBackdrop: { flex: 1, justifyContent: 'flex-end', backgroundColor: 'rgba(0,0,0,0.4)' },
  chatPanel: { height: '72%', backgroundColor: '#f5f7f5', borderTopLeftRadius: 18, borderTopRightRadius: 18, padding: 14 },
  chatHeader: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', paddingBottom: 10, borderBottomWidth: 1, borderBottomColor: '#ddd' },
  chatTitle: { fontSize: 18, fontWeight: 'bold', color: '#168447' }, chatClose: { color: '#b83232', fontWeight: 'bold', padding: 6 },
  chatMessages: { flex: 1 }, chatBubble: { maxWidth: '85%', borderRadius: 12, padding: 9, marginVertical: 5 },
  myChatBubble: { alignSelf: 'flex-end', backgroundColor: '#d9f1df' }, otherChatBubble: { alignSelf: 'flex-start', backgroundColor: '#fff' },
  chatSender: { fontSize: 10, color: '#666', marginBottom: 3 }, chatMessageText: { fontSize: 15, color: '#222', textAlign: 'right' },
  chatComposer: { flexDirection: 'row', alignItems: 'center', gap: 7, paddingTop: 8 },
  chatInput: { flex: 1, minHeight: 42, maxHeight: 90, backgroundColor: '#fff', borderRadius: 9, borderWidth: 1, borderColor: '#ddd', paddingHorizontal: 10, paddingVertical: 7 },
  chatSend: { backgroundColor: '#168447', borderRadius: 8, paddingHorizontal: 14, paddingVertical: 12 },
  driverMapTop: { position: 'absolute', top: 12, left: 12, right: 12, backgroundColor: 'rgba(255,255,255,0.96)', borderRadius: 12, padding: 10, elevation: 20 },
  driverMapTitle: { textAlign: 'center', color: '#168447', fontWeight: 'bold', fontSize: 18 },
  driverMapSubtitle: { textAlign: 'center', color: '#444', marginTop: 3, marginBottom: 7 },
  driverAvailabilityButton: { alignSelf: 'center', backgroundColor: '#168447', paddingVertical: 7, paddingHorizontal: 14, borderRadius: 8 },
  driverMapBottom: { position: 'absolute', bottom: 76, left: 12, right: 12, backgroundColor: 'rgba(255,255,255,0.97)', borderRadius: 12, padding: 11, elevation: 24 },
  driverRequestTitle: { textAlign: 'center', color: '#168447', fontSize: 17, fontWeight: 'bold', marginBottom: 6 },
  driverRequestInfo: { textAlign: 'right', color: '#222', fontSize: 13, marginBottom: 4 },
  driverRequestFare: { textAlign: 'right', color: '#222', fontSize: 15, fontWeight: 'bold', marginTop: 2 },
  driverDecisionRow: { flexDirection: 'row', gap: 8, marginTop: 8 },
  driverDecisionButton: { flex: 1, paddingVertical: 8, borderRadius: 8, alignItems: 'center' },
  driverAcceptButton: { backgroundColor: '#168447' },
  driverRejectButton: { backgroundColor: '#b83232' },
  driverFinishButton: { backgroundColor: '#168447', paddingVertical: 8, borderRadius: 8, alignItems: 'center', marginTop: 7 },
  smallButtonText: { color: '#fff', fontWeight: 'bold', fontSize: 13 },
  driverMapHint: { textAlign: 'center', color: '#666', fontSize: 11, marginTop: 5 },
   logo: { fontSize: 55, marginBottom: 8 }, title: { fontSize: 29, fontWeight: 'bold', color: '#168447', marginBottom: 5 },
  subtitle: { fontSize: 16, color: '#555', marginBottom: 28 },
  sectionTitle: { width: '100%', textAlign: 'right', fontSize: 18, fontWeight: 'bold', color: '#222', marginTop: 15, marginBottom: 12 },
  inputLabel: { width: '100%', textAlign: 'right', color: '#222', fontSize: 15, fontWeight: 'bold', marginBottom: 6, marginTop: 4 },
  input: { width: '100%', backgroundColor: '#fff', borderWidth: 1, borderColor: '#ddd', borderRadius: 10, padding: 14, marginBottom: 12, fontSize: 16 },
  photoButton: { width: '100%', backgroundColor: '#e8f5ec', borderWidth: 1, borderColor: '#168447', padding: 14, borderRadius: 10, alignItems: 'center', marginBottom: 10 },
  photoButtonText: { color: '#168447', fontWeight: 'bold', fontSize: 16 },
  profilePhotoPreview: { width: 120, height: 120, borderRadius: 60, alignSelf: 'center', marginBottom: 14 },
  driverPhoto: { width: 110, height: 110, borderRadius: 55, alignSelf: 'center', marginVertical: 12 },
  row: { width: '100%', flexDirection: 'row', gap: 10, marginBottom: 15 },
  roleButton: { flex: 1, backgroundColor: '#777', padding: 15, borderRadius: 10, alignItems: 'center' }, activeRole: { backgroundColor: '#168447' },
  mainButton: { width: '100%', backgroundColor: '#168447', padding: 16, borderRadius: 10, alignItems: 'center', marginTop: 12 }, availableButton: { backgroundColor: '#2375c9' },
  buttonText: { color: '#fff', fontWeight: 'bold', fontSize: 17 },
  locationButton: { flex: 1, backgroundColor: '#fff', borderWidth: 1, borderColor: '#168447', padding: 10, borderRadius: 10, alignItems: 'center' }, selectedLocationButton: { backgroundColor: '#168447' }, locationButtonText: { color: '#168447', fontWeight: 'bold', fontSize: 14 }, selectedLocationButtonText: { color: '#fff' },
  fareBox: { width: '100%', backgroundColor: '#fff3c4', padding: 18, borderRadius: 10, marginTop: 12 }, fareText: { textAlign: 'center', fontSize: 20, fontWeight: 'bold', color: '#333', marginBottom: 8 },
  info: { width: '100%', textAlign: 'right', fontSize: 16, marginBottom: 8, color: '#222' }, note: { textAlign: 'center', color: '#666', marginTop: 15, lineHeight: 24 },
  rideCard: { width: '100%', backgroundColor: '#fff', borderWidth: 1, borderColor: '#ddd', borderRadius: 12, padding: 14, marginTop: 10 },
});