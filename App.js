import React, { useState } from 'react';
import {
  View,
  Text,
  TextInput,
  TouchableOpacity,
  StyleSheet,
  ScrollView,
  Alert
} from 'react-native';
const FIREBASE_API_KEY = 'AIzaSyCAsR8G0n8qkIMeRRAq5t_oODYEm3DjuKs';
const FIREBASE_PROJECT_ID = 'taxi-friends-karbala';

const areas = ['مركز كربلاء', 'الهندية', 'الحسينية'];

// حساب أجرة الرحلة
function getFare(from, to) {
  if (!from || !to) return null;

  // داخل مركز كربلاء
  if (from === 'مركز كربلاء' && to === 'مركز كربلاء') {
    return 3000;
  }

  // كربلاء والهندية أو الحسينية بالاتجاهين
  if (
    (from === 'مركز كربلاء' && to === 'الهندية') ||
    (from === 'الهندية' && to === 'مركز كربلاء') ||
    (from === 'مركز كربلاء' && to === 'الحسينية') ||
    (from === 'الحسينية' && to === 'مركز كربلاء')
  ) {
    return 8000;
  }

  return null;
}

export default function App() {
  const [role, setRole] = useState('passenger');

  const [name, setName] = useState('');
  const [phone, setPhone] = useState('');
  const [loggedIn, setLoggedIn] = useState(false);

  // بيانات السيارة
  const [carType, setCarType] = useState('');
  const [carModel, setCarModel] = useState('');
  const [carColor, setCarColor] = useState('');
  const [plate, setPlate] = useState('');

  const [available, setAvailable] = useState(false);

  // بيانات الرحلة
  const [from, setFrom] = useState('مركز كربلاء');
  const [to, setTo] = useState('الهندية');
  const [rideRequested, setRideRequested] = useState(false);

  const [driverStatus, setDriverStatus] = useState('new');

  const fare = getFare(from, to);

  // تسجيل الحساب التجريبي
  const register = () => {
    if (!name.trim() || !phone.trim()) {
      Alert.alert('تنبيه', 'يرجى إدخال الاسم ورقم الهاتف');
      return;
    }

    if (role === 'driver') {
      if (
        !carType.trim() ||
        !carModel.trim() ||
        !carColor.trim() ||
        !plate.trim()
      ) {
        Alert.alert('تنبيه', 'يرجى إكمال بيانات السيارة');
        return;
      }
    }

    setLoggedIn(true);
  };

  // تبديل وضع الراكب والسائق
  const switchRole = () => {
    setRole(role === 'passenger' ? 'driver' : 'passenger');
    setDriverStatus('new');
  };

  // طلب رحلة تجريبي
  const requestRide = () => {
    if (!fare) {
      Alert.alert('تنبيه', 'السعر غير محدد لهذا المسار');
      return;
    }

    setRideRequested(true);

    Alert.alert(
      'تم',
      'تم تسجيل طلبك التجريبي'
    );
  };

  // تغيير حالة الرحلة
  const driverAction = (status) => {
    setDriverStatus(status);
  };

  // تسجيل الخروج
  const logout = () => {
    setLoggedIn(false);
    setAvailable(false);
    setRideRequested(false);
    setDriverStatus('new');
  };

  // حقول الإدخال
  const field = (label, value, setter, placeholder) => (
    <View>
      <Text style={styles.label}>{label}</Text>

      <TextInput
        style={styles.input}
        value={value}
        onChangeText={setter}
        placeholder={placeholder}
        textAlign="right"
      />
    </View>
  );

  // أزرار المناطق
  const areaButton = (area, selected, onPress) => (
    <TouchableOpacity
      key={area}
      style={[
        styles.area,
        selected && styles.selected
      ]}
      onPress={onPress}
    >
      <Text style={styles.areaText}>
        {selected ? '🔘 ' : '⚪ '}{area}
      </Text>
    </TouchableOpacity>
  );

  // شاشة تسجيل الحساب
  if (!loggedIn) {
    return (
      <ScrollView
        contentContainerStyle={styles.container}
      >
        <Text style={styles.logo}>🚕</Text>

        <Text style={styles.title}>
          تكسي الأصدقاء
        </Text>

        <Text style={styles.subtitle}>
          مشوارك بأمان وراحة
        </Text>

        <View style={styles.card}>
          <Text style={styles.heading}>
            إنشاء حساب
          </Text>

          <View style={styles.row}>
            <TouchableOpacity
              style={[
                styles.roleButton,
                role === 'passenger' && styles.selected
              ]}
              onPress={() => setRole('passenger')}
            >
              <Text style={styles.areaText}>
                👤 راكب
              </Text>
            </TouchableOpacity>

            <TouchableOpacity
              style={[
                styles.roleButton,
                role === 'driver' && styles.selected
              ]}
              onPress={() => setRole('driver')}
            >
              <Text style={styles.areaText}>
                🚘 سائق
              </Text>
            </TouchableOpacity>
          </View>

          {field(
            'الاسم الكامل',
            name,
            setName,
            'أدخل اسمك'
          )}

          {field(
            'رقم الهاتف',
            phone,
            setPhone,
            '07xxxxxxxxx'
          )}

          {role === 'driver' && (
            <>
              <Text style={styles.section}>
                بيانات السيارة
              </Text>

              {field(
                'نوع السيارة',
                carType,
                setCarType,
                'مثلاً تويوتا'
              )}

              {field(
                'موديل السيارة',
                carModel,
                setCarModel,
                'مثلاً 2022'
              )}

              {field(
                'لون السيارة',
                carColor,
                setCarColor,
                'مثلاً أبيض'
              )}

              {field(
                'رقم اللوحة',
                plate,
                setPlate,
                'رقم اللوحة'
              )}
            </>
          )}

          <TouchableOpacity
            style={styles.button}
            onPress={register}
          >
            <Text style={styles.buttonText}>
              متابعة
            </Text>
          </TouchableOpacity>
        </View>
      </ScrollView>
    );
  }

  // الشاشة الرئيسية
  return (
    <ScrollView
      contentContainerStyle={styles.container}
    >
      <Text style={styles.logo}>🚕</Text>

      <Text style={styles.title}>
        تكسي الأصدقاء
      </Text>

      <Text style={styles.subtitle}>
        أهلاً {name}
      </Text>

      <View style={styles.card}>
        <Text style={styles.heading}>
          {role === 'passenger'
            ? 'وضع الراكب'
            : 'وضع السائق'}
        </Text>

        <TouchableOpacity
          style={styles.switchButton}
          onPress={switchRole}
        >
          <Text style={styles.switchText}>
            التبديل إلى {
              role === 'passenger'
                ? 'وضع السائق'
                : 'وضع الراكب'
            }
          </Text>
        </TouchableOpacity>

        {role === 'passenger' ? (
          <>
            <Text style={styles.section}>
              احجز رحلتك
            </Text>

            <Text style={styles.label}>
              منطقة الانطلاق
            </Text>

            {areas.map(area =>
              areaButton(
                area,
                from === area,
                () => {
                  setFrom(area);
                  setRideRequested(false);
                }
              )
            )}

            <Text style={styles.label}>
              منطقة الوصول
            </Text>

            {areas.map(area =>
              areaButton(
                area,
                to === area,
                () => {
                  setTo(area);
                  setRideRequested(false);
                }
              )
            )}

            <View style={styles.priceBox}>
              <Text style={styles.label}>
                أجرة الرحلة
              </Text>

              <Text style={styles.price}>
                {fare
                  ? `${fare.toLocaleString('en-US')} دينار`
                  : 'السعر غير محدد'}
              </Text>
            </View>

            <TouchableOpacity
              style={styles.button}
              onPress={requestRide}
            >
              <Text style={styles.buttonText}>
                طلب سيارة تكسي
              </Text>
            </TouchableOpacity>

            {rideRequested && (
              <Text style={styles.success}>
                تم تسجيل الطلب تجريبياً
              </Text>
            )}
          </>
        ) : (
          <>
            <Text style={styles.section}>
              بيانات سيارتك
            </Text>

            <Text style={styles.info}>
              نوع السيارة: {carType}
            </Text>

            <Text style={styles.info}>
              الموديل: {carModel}
            </Text>

            <Text style={styles.info}>
              اللون: {carColor}
            </Text>

            <Text style={styles.info}>
              رقم اللوحة: {plate}
            </Text>

            <View style={styles.priceBox}>
              <Text style={styles.label}>
                حالة السائق
              </Text>

              <Text style={styles.price}>
                {available
                  ? 'متاح لاستقبال الطلبات'
                  : 'غير متاح'}
              </Text>
            </View>

            <TouchableOpacity
              style={[
                styles.button,
                {
                  backgroundColor:
                    available ? '#A33' : '#16834B'
                }
              ]}
              onPress={() => setAvailable(!available)}
            >
              <Text style={styles.buttonText}>
                {available
                  ? 'إيقاف استقبال الطلبات'
                  : 'أنا متاح للعمل'}
              </Text>
            </TouchableOpacity>

            <Text style={styles.section}>
              طلبات الرحلات
            </Text>

            <View style={styles.requestBox}>
              <Text style={styles.heading}>
                طلب تجريبي
              </Text>

              <Text style={styles.info}>
                الراكب: أحمد
              </Text>

              <Text style={styles.info}>
                الانطلاق: مركز كربلاء
              </Text>

              <Text style={styles.info}>
                الوصول: الهندية
              </Text>

              <Text style={styles.price}>
                8000 دينار
              </Text>

              {driverStatus === 'new' && (
                <>
                  <TouchableOpacity
                    style={styles.button}
                    onPress={() => {
                      if (!available) {
                        Alert.alert(
                          'تنبيه',
                          'يجب تفعيل حالة متاح أولاً'
                        );
                        return;
                      }

                      driverAction('accepted');
                    }}
                  >
                    <Text style={styles.buttonText}>
                      قبول الرحلة
                    </Text>
                  </TouchableOpacity>

                  <TouchableOpacity
                    style={styles.rejectButton}
                    onPress={() =>
                      driverAction('rejected')
                    }
                  >
                    <Text style={styles.buttonText}>
                      رفض الرحلة
                    </Text>
                  </TouchableOpacity>
                </>
              )}

              {driverStatus === 'accepted' && (
                <>
                  <Text style={styles.success}>
                    تم قبول الرحلة
                  </Text>

                  <TouchableOpacity
                    style={styles.button}
                    onPress={() =>
                      driverAction('started')
                    }
                  >
                    <Text style={styles.buttonText}>
                      بدء الرحلة
                    </Text>
                  </TouchableOpacity>
                </>
              )}

              {driverStatus === 'started' && (
                <>
                  <Text style={styles.success}>
                    الرحلة قيد التنفيذ
                  </Text>

                  <TouchableOpacity
                    style={styles.button}
                    onPress={() =>
                      driverAction('completed')
                    }
                  >
                    <Text style={styles.buttonText}>
                      إنهاء الرحلة
                    </Text>
                  </TouchableOpacity>
                </>
              )}

              {driverStatus === 'completed' && (
                <Text style={styles.success}>
                  اكتملت الرحلة تجريبياً
                </Text>
              )}

              {driverStatus === 'rejected' && (
                <Text style={styles.rejectText}>
                  تم رفض الطلب تجريبياً
                </Text>
              )}
            </View>
          </>
        )}

        <TouchableOpacity
          style={styles.logout}
          onPress={logout}
        >
          <Text style={styles.logoutText}>
            تسجيل الخروج
          </Text>
        </TouchableOpacity>
      </View>
    </ScrollView>
  );
}

// تنسيقات التطبيق
const styles = StyleSheet.create({
  container: {
    flexGrow: 1,
    backgroundColor: '#F2F7F3',
    justifyContent: 'center',
    padding: 20,
    paddingTop: 40
  },

  logo: {
    fontSize: 55,
    textAlign: 'center'
  },

  title: {
    fontSize: 29,
    fontWeight: 'bold',
    color: '#16834B',
    textAlign: 'center'
  },

  subtitle: {
    fontSize: 15,
    color: '#777',
    textAlign: 'center',
    marginTop: 8,
    marginBottom: 22
  },

  card: {
    backgroundColor: '#FFF',
    padding: 20,
    borderRadius: 18,
    elevation: 4
  },

  heading: {
    fontSize: 22,
    fontWeight: 'bold',
    textAlign: 'right',
    marginBottom: 12
  },

  section: {
    fontSize: 19,
    fontWeight: 'bold',
    color: '#16834B',
    textAlign: 'right',
    marginTop: 20,
    marginBottom: 10
  },

  label: {
    textAlign: 'right',
    fontWeight: 'bold',
    marginTop: 14,
    marginBottom: 8,
    color: '#333'
  },

  input: {
    borderWidth: 1,
    borderColor: '#DDD',
    borderRadius: 10,
    padding: 13,
    fontSize: 16
  },

  row: {
    flexDirection: 'row-reverse',
    marginBottom: 10
  },

  roleButton: {
    flex: 1,
    padding: 13,
    borderWidth: 1,
    borderColor: '#DDD',
    borderRadius: 10,
    alignItems: 'center',
    marginHorizontal: 4
  },

  selected: {
    borderColor: '#16834B',
    borderWidth: 2,
    backgroundColor: '#E3F4E9'
  },

  area: {
    borderWidth: 1,
    borderColor: '#DDD',
    padding: 13,
    borderRadius: 10,
    marginBottom: 8
  },

  areaText: {
    textAlign: 'right',
    fontSize: 16
  },

  button: {
    backgroundColor: '#16834B',
    padding: 15,
    borderRadius: 12,
    alignItems: 'center',
    marginTop: 15
  },

  buttonText: {
    color: '#FFF',
    fontSize: 17,
    fontWeight: 'bold'
  },

  switchButton: {
    backgroundColor: '#FFF5D6',
    padding: 13,
    borderRadius: 10,
    alignItems: 'center'
  },

  switchText: {
    color: '#765B00',
    fontWeight: 'bold'
  },

  priceBox: {
    backgroundColor: '#FFF8DF',
    padding: 15,
    borderRadius: 12,
    marginTop: 18
  },

  price: {
    fontSize: 22,
    fontWeight: 'bold',
    color: '#16834B',
    textAlign: 'center',
    marginTop: 8
  },

  info: {
    textAlign: 'right',
    fontSize: 16,
    marginVertical: 5
  },

  requestBox: {
    backgroundColor: '#F8FAF8',
    padding: 15,
    borderRadius: 12,
    borderWidth: 1,
    borderColor: '#DDD'
  },

  success: {
    color: '#16834B',
    textAlign: 'center',
    fontWeight: 'bold',
    marginTop: 15,
    fontSize: 16
  },

  rejectButton: {
    backgroundColor: '#A33',
    padding: 14,
    borderRadius: 10,
    alignItems: 'center',
    marginTop: 10
  },

  rejectText: {
    color: '#A33',
    textAlign: 'center',
    marginTop: 15
  },

  logout: {
    alignItems: 'center',
    padding: 15,
    marginTop: 10
  },

  logoutText: {
    color: '#A33',
    fontWeight: 'bold'
  }
});
async function saveToFirebase(collection, documentId, data) {
  const url = `https://firestore.googleapis.com/v1/projects/${FIREBASE_PROJECT_ID}/databases/(default)/documents/${collection}/${documentId}?key=${FIREBASE_API_KEY}`;

  const fields = {};

  Object.keys(data).forEach((key) => {
    const value = data[key];

    if (typeof value === 'string') {
      fields[key] = { stringValue: value };
    } else if (typeof value === 'number') {
      fields[key] = { integerValue: String(value) };
    } else if (typeof value === 'boolean') {
      fields[key] = { booleanValue: value };
    }
  });

  try {
    const response = await fetch(url, {
      method: 'PATCH',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ fields })
    });

    const result = await response.json();

    if (!response.ok) {
      throw new Error(result.error?.message || 'Firebase error');
    }

    return true;
  } catch (error) {
    Alert.alert('خطأ', error.message);
    return false;
  }
}