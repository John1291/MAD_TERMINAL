// ================================================================
//  QuickBite Food Delivery App — Lab Exam (All 5 Questions)
//  Student: FA23-BCS-059 | COMSATS University, Attock
// ================================================================
//
//  ▶ SNACK EXPO SETUP — Add these packages in the Dependencies panel:
//    • @react-native-async-storage/async-storage
//    • @react-navigation/native
//    • @react-navigation/native-stack
//    • @react-navigation/bottom-tabs
//    • react-native-safe-area-context
//    • react-native-screens
//
//  ▶ FIREBASE SETUP (replace the 3 values below):
//    1. Go to console.firebase.google.com → your project → Project Settings
//    2. Under "Your apps" copy the Web API Key  → paste in FB_API_KEY
//    3. Copy the Project ID                      → paste in FB_PROJECT_ID
//    4. Enable Email/Password in Authentication → Sign-in methods
//    5. Create a Firestore database (test mode)
// ================================================================

import React, { useState, useEffect, createContext, useContext } from 'react';
import {
  View, Text, TextInput, TouchableOpacity, FlatList,
  StyleSheet, ScrollView, Alert, ActivityIndicator,
  SafeAreaView, StatusBar, Image, Modal, RefreshControl,
} from 'react-native';
import AsyncStorage from '@react-native-async-storage/async-storage';
import { NavigationContainer } from '@react-navigation/native';
import { createNativeStackNavigator } from '@react-navigation/native-stack';
import { createBottomTabNavigator } from '@react-navigation/bottom-tabs';
import { Ionicons } from '@expo/vector-icons';

// ──────────────────────────────────────────────────────────────
//  FIREBASE CONFIG  ← Replace these 3 values with yours
// ──────────────────────────────────────────────────────────────
const FB_API_KEY    = 'AIzaSyC4PaQ1aVUJ8gw3c_lJVQSsxpk_7ENS1uk'; // ← Web API Key
const FB_PROJECT_ID = 'your-project-id-here';                     // ← ⚠️ REPLACE THIS with your Firebase Project ID

const AUTH_URL = `https://identitytoolkit.googleapis.com/v1/accounts`;
const FS_URL   = `https://firestore.googleapis.com/v1/projects/${FB_PROJECT_ID}/databases/(default)/documents`;

// ──────────────────────────────────────────────────────────────
//  THEME  (Pink & Purple palette)
// ──────────────────────────────────────────────────────────────
const C = {
  primary:   '#E91E63',    // Vibrant pink
  secondary: '#9C27B0',    // Deep purple
  dark:      '#0D1117',
  card:      '#161B22',
  surface:   '#21262D',
  text:      '#E6EDF3',
  muted:     '#8B949E',
  success:   '#3FB950',
  danger:    '#F85149',
  white:     '#FFFFFF',
  border:    '#30363D',
};

// ──────────────────────────────────────────────────────────────
//  AUTH CONTEXT
// ──────────────────────────────────────────────────────────────
const AuthContext = createContext(null);
const useAuth = () => useContext(AuthContext);

// ──────────────────────────────────────────────────────────────
//  FIREBASE REST HELPERS  (Question 1 & 2)
// ──────────────────────────────────────────────────────────────

const fbSignup = async (email, password) => {
  const res = await fetch(`${AUTH_URL}:signUp?key=${FB_API_KEY}`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ email, password, returnSecureToken: true }),
  });
  const data = await res.json();
  if (data.error) throw new Error(data.error.message);
  return data;
};

const fbLogin = async (email, password) => {
  const res = await fetch(`${AUTH_URL}:signInWithPassword?key=${FB_API_KEY}`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ email, password, returnSecureToken: true }),
  });
  const data = await res.json();
  if (data.error) throw new Error(data.error.message);
  return data;
};

// Firestore: convert JS object → Firestore field format
const toFields = (obj) => {
  const fields = {};
  Object.entries(obj).forEach(([k, v]) => {
    if (typeof v === 'string')  fields[k] = { stringValue: v };
    else if (typeof v === 'number') fields[k] = { doubleValue: v };
    else if (typeof v === 'boolean') fields[k] = { booleanValue: v };
  });
  return fields;
};

// Firestore: convert document → plain JS object
const fromDoc = (doc) => {
  const obj = { _docName: doc.name };
  if (!doc.fields) return obj;
  Object.entries(doc.fields).forEach(([k, v]) => {
    obj[k] = v.stringValue ?? v.doubleValue ?? v.booleanValue ?? null;
  });
  return obj;
};

const fsAddDoc = async (collection, payload, token) => {
  const res = await fetch(`${FS_URL}/${collection}`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${token}` },
    body: JSON.stringify({ fields: toFields(payload) }),
  });
  const data = await res.json();
  if (data.error) throw new Error(data.error.message);
  return data;
};

const fsGetDocs = async (collection, token) => {
  const res = await fetch(`${FS_URL}/${collection}`, {
    headers: { Authorization: `Bearer ${token}` },
  });
  const data = await res.json();
  if (data.error) throw new Error(data.error.message);
  return (data.documents || []).map(fromDoc).reverse();
};

const fsDeleteDoc = async (docName, token) => {
  const res = await fetch(`https://firestore.googleapis.com/v1/${docName}`, {
    method: 'DELETE',
    headers: { Authorization: `Bearer ${token}` },
  });
  return res.ok;
};

// ──────────────────────────────────────────────────────────────
//  ASYNCSTORAGE HELPERS  (Question 3)
// ──────────────────────────────────────────────────────────────
const FAV_KEY = '@quickbite_favorites';

const loadFavs = async () => {
  try {
    const val = await AsyncStorage.getItem(FAV_KEY);
    return val ? JSON.parse(val) : [];
  } catch { return []; }
};

const storeFavs = async (items) => {
  await AsyncStorage.setItem(FAV_KEY, JSON.stringify(items));
};

// ──────────────────────────────────────────────────────────────
//  SHARED REUSABLE COMPONENTS  (Question 5)
// ──────────────────────────────────────────────────────────────

// Custom Button Component
const AppButton = ({ title, onPress, style, outline, danger }) => (
  <TouchableOpacity
    onPress={onPress}
    activeOpacity={0.8}
    style={[{
      backgroundColor: outline ? 'transparent' : danger ? C.danger : C.primary,
      borderWidth: outline ? 1.5 : 0,
      borderColor: C.primary,
      borderRadius: 14,
      paddingVertical: 15,
      alignItems: 'center',
      marginVertical: 6,
    }, style]}
  >
    <Text style={{ color: outline ? C.primary : C.white, fontWeight: '700', fontSize: 16 }}>
      {title}
    </Text>
  </TouchableOpacity>
);

// Search Bar Component
const SearchBar = ({ value, onChangeText, placeholder }) => (
  <View style={{
    flexDirection: 'row', backgroundColor: C.surface, borderRadius: 14,
    paddingHorizontal: 14, alignItems: 'center', marginVertical: 10,
    borderWidth: 1, borderColor: C.border,
  }}>
    <Ionicons name="search" size={20} color={C.muted} />
    <TextInput
      value={value}
      onChangeText={onChangeText}
      placeholder={placeholder || 'Search...'}
      placeholderTextColor={C.muted}
      style={{ flex: 1, paddingVertical: 13, paddingLeft: 10, color: C.text, fontSize: 15 }}
    />
    {value ? (
      <TouchableOpacity onPress={() => onChangeText('')}>
        <Ionicons name="close-circle" size={20} color={C.muted} />
      </TouchableOpacity>
    ) : null}
  </View>
);

// Food Card Component
const FoodCard = ({ item, onPress }) => {
  const price = ((parseInt(item.idMeal) % 500) / 10 + 5.99).toFixed(2);
  return (
    <TouchableOpacity onPress={() => onPress(item, price)} activeOpacity={0.85}
      style={{
        backgroundColor: C.card, borderRadius: 18, marginBottom: 18,
        overflow: 'hidden', borderWidth: 1, borderColor: C.border,
        shadowColor: '#000', shadowOpacity: 0.4, shadowRadius: 8,
      }}>
      <Image source={{ uri: item.strMealThumb }} style={{ width: '100%', height: 190 }} resizeMode="cover" />
      <View style={{ position: 'absolute', top: 12, right: 12, backgroundColor: C.primary,
        borderRadius: 10, paddingHorizontal: 10, paddingVertical: 4 }}>
        <Text style={{ color: C.white, fontWeight: '800', fontSize: 13 }}>${price}</Text>
      </View>
      <View style={{ padding: 14 }}>
        <Text style={{ color: C.text, fontWeight: '700', fontSize: 16, marginBottom: 4 }} numberOfLines={1}>
          {item.strMeal}
        </Text>
        <View style={{ flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center' }}>
          <Text style={{ color: C.muted, fontSize: 13 }}>{item.strCategory} • {item.strArea}</Text>
          <View style={{ flexDirection: 'row', alignItems: 'center' }}>
            <Ionicons name="star" size={13} color="#FFD700" />
            <Text style={{ color: '#FFD700', fontWeight: '700', fontSize: 13, marginLeft: 3 }}>
              {(4 + (parseInt(item.idMeal) % 10) / 10).toFixed(1)}
            </Text>
          </View>
        </View>
        <Text style={{ color: C.muted, fontSize: 12, marginTop: 6 }}>🚴 20–35 min delivery</Text>
      </View>
    </TouchableOpacity>
  );
};

// Shared input style
const inp = {
  backgroundColor: C.surface, borderWidth: 1, borderColor: C.border,
  borderRadius: 14, paddingHorizontal: 16, paddingVertical: 14,
  color: C.text, fontSize: 15, marginBottom: 4,
};

// ──────────────────────────────────────────────────────────────
//  QUESTION 1 — AUTH SCREENS
// ──────────────────────────────────────────────────────────────

// Welcome / Splash Screen
const WelcomeScreen = ({ navigation }) => (
  <SafeAreaView style={{ flex: 1, backgroundColor: C.dark }}>
    <StatusBar barStyle="light-content" backgroundColor={C.dark} />
    <View style={{ flex: 1, justifyContent: 'center', alignItems: 'center', padding: 32 }}>

      {/* Logo */}
      <View style={{
        width: 130, height: 130, borderRadius: 65, backgroundColor: C.primary,
        justifyContent: 'center', alignItems: 'center', marginBottom: 28,
        shadowColor: C.primary, shadowOpacity: 0.5, shadowRadius: 30, elevation: 12,
      }}>
        <Text style={{ fontSize: 64 }}>🍔</Text>
      </View>

      <Text style={{ fontSize: 42, fontWeight: '900', color: C.text, letterSpacing: -1 }}>QuickBite</Text>
      <Text style={{ color: C.muted, fontSize: 16, marginTop: 10, marginBottom: 60, textAlign: 'center' }}>
        Delicious food, lightning-fast delivery 🚀
      </Text>

      <View style={{ width: '100%' }}>
        <AppButton title="🍽️  Get Started" onPress={() => navigation.navigate('Signup')} />
        <AppButton title="Already have an account? Login" onPress={() => navigation.navigate('Login')} outline />
      </View>

      <Text style={{ color: C.muted, fontSize: 12, marginTop: 30, textAlign: 'center' }}>
        By continuing you agree to our Terms & Privacy Policy
      </Text>
    </View>
  </SafeAreaView>
);

// Login Screen
const LoginScreen = ({ navigation }) => {
  const { login } = useAuth();
  const [email, setEmail]       = useState('');
  const [password, setPassword] = useState('');
  const [loading, setLoading]   = useState(false);
  const [showPw, setShowPw]     = useState(false);

  const validate = () => {
    if (!email.trim() || !password) { Alert.alert('⚠️ Error', 'All fields are required'); return false; }
    if (!email.includes('@') || !email.includes('.')) { Alert.alert('⚠️ Error', 'Enter a valid email address'); return false; }
    if (password.length < 6) { Alert.alert('⚠️ Error', 'Password must be at least 6 characters'); return false; }
    return true;
  };

  const handleLogin = async () => {
    if (!validate()) return;
    setLoading(true);
    try {
      const data = await fbLogin(email.trim().toLowerCase(), password);
      await login(data);
      Alert.alert('✅ Welcome Back!', `Logged in as ${email}`);
    } catch (e) {
      Alert.alert('❌ Login Failed', e.message.replace(/_/g, ' ').toLowerCase());
    } finally { setLoading(false); }
  };

  return (
    <SafeAreaView style={{ flex: 1, backgroundColor: C.dark }}>
      <ScrollView contentContainerStyle={{ padding: 26, paddingTop: 50 }} keyboardShouldPersistTaps="handled">
        <TouchableOpacity onPress={() => navigation.goBack()} style={{ marginBottom: 28 }}>
          <Ionicons name="arrow-back" size={28} color={C.text} />
        </TouchableOpacity>

        <Text style={{ fontSize: 32, fontWeight: '800', color: C.text }}>Welcome back 👋</Text>
        <Text style={{ color: C.muted, fontSize: 15, marginTop: 6, marginBottom: 36 }}>
          Sign in to your QuickBite account
        </Text>

        <Text style={{ color: C.muted, fontSize: 13, marginBottom: 8 }}>Email Address</Text>
        <TextInput value={email} onChangeText={setEmail} style={inp}
          keyboardType="email-address" autoCapitalize="none"
          placeholder="you@example.com" placeholderTextColor={C.muted} />

        <Text style={{ color: C.muted, fontSize: 13, marginBottom: 8, marginTop: 14 }}>Password</Text>
        <View>
          <TextInput value={password} onChangeText={setPassword} style={[inp, { paddingRight: 52 }]}
            secureTextEntry={!showPw} placeholder="••••••••" placeholderTextColor={C.muted} />
          <TouchableOpacity onPress={() => setShowPw(!showPw)}
            style={{ position: 'absolute', right: 16, top: 14 }}>
            <Ionicons name={showPw ? 'eye-off-outline' : 'eye-outline'} size={22} color={C.muted} />
          </TouchableOpacity>
        </View>

        <AppButton
          title={loading ? 'Signing in...' : '→  Login'}
          onPress={handleLogin} style={{ marginTop: 28 }} />

        <TouchableOpacity onPress={() => navigation.navigate('Signup')} style={{ alignItems: 'center', marginTop: 14 }}>
          <Text style={{ color: C.muted }}>
            Don't have an account?{' '}
            <Text style={{ color: C.primary, fontWeight: '700' }}>Sign Up</Text>
          </Text>
        </TouchableOpacity>
      </ScrollView>
    </SafeAreaView>
  );
};

// Signup Screen
const SignupScreen = ({ navigation }) => {
  const { login } = useAuth();
  const [name, setName]         = useState('');
  const [email, setEmail]       = useState('');
  const [password, setPassword] = useState('');
  const [confirm, setConfirm]   = useState('');
  const [loading, setLoading]   = useState(false);

  const validate = () => {
    if (!name.trim() || !email.trim() || !password || !confirm) {
      Alert.alert('⚠️ Error', 'All fields are required'); return false;
    }
    if (name.trim().length < 2) { Alert.alert('⚠️ Error', 'Enter your full name'); return false; }
    if (!email.includes('@') || !email.includes('.')) { Alert.alert('⚠️ Error', 'Enter a valid email'); return false; }
    if (password.length < 6) { Alert.alert('⚠️ Error', 'Password must be at least 6 characters'); return false; }
    if (password !== confirm) { Alert.alert('⚠️ Error', 'Passwords do not match'); return false; }
    return true;
  };

  const handleSignup = async () => {
    if (!validate()) return;
    setLoading(true);
    try {
      const data = await fbSignup(email.trim().toLowerCase(), password);
      data.displayName = name.trim();
      await login(data);
      Alert.alert('🎉 Account Created!', `Welcome to QuickBite, ${name}!`);
    } catch (e) {
      Alert.alert('❌ Signup Failed', e.message.replace(/_/g, ' ').toLowerCase());
    } finally { setLoading(false); }
  };

  const fields = [
    { label: 'Full Name',         val: name,     set: setName,     placeholder: 'Ali Khan',           type: 'default',  cap: 'words'  },
    { label: 'Email Address',     val: email,    set: setEmail,    placeholder: 'ali@example.com',    type: 'email-address', cap: 'none' },
    { label: 'Password',          val: password, set: setPassword, placeholder: '••••••••',           secure: true  },
    { label: 'Confirm Password',  val: confirm,  set: setConfirm,  placeholder: '••••••••',           secure: true  },
  ];

  return (
    <SafeAreaView style={{ flex: 1, backgroundColor: C.dark }}>
      <ScrollView contentContainerStyle={{ padding: 26, paddingTop: 50 }} keyboardShouldPersistTaps="handled">
        <TouchableOpacity onPress={() => navigation.goBack()} style={{ marginBottom: 28 }}>
          <Ionicons name="arrow-back" size={28} color={C.text} />
        </TouchableOpacity>

        <Text style={{ fontSize: 32, fontWeight: '800', color: C.text }}>Create Account 🍽️</Text>
        <Text style={{ color: C.muted, fontSize: 15, marginTop: 6, marginBottom: 36 }}>
          Join thousands of food lovers
        </Text>

        {fields.map((f, i) => (
          <View key={i}>
            <Text style={{ color: C.muted, fontSize: 13, marginBottom: 8, marginTop: i > 0 ? 14 : 0 }}>
              {f.label}
            </Text>
            <TextInput
              value={f.val} onChangeText={f.set}
              keyboardType={f.type || 'default'}
              autoCapitalize={f.cap || 'none'}
              secureTextEntry={!!f.secure}
              placeholder={f.placeholder} placeholderTextColor={C.muted}
              style={inp}
            />
          </View>
        ))}

        <AppButton
          title={loading ? 'Creating Account...' : '🎉  Create Account'}
          onPress={handleSignup} style={{ marginTop: 28 }} />

        <TouchableOpacity onPress={() => navigation.navigate('Login')} style={{ alignItems: 'center', marginTop: 14 }}>
          <Text style={{ color: C.muted }}>
            Already have an account?{' '}
            <Text style={{ color: C.primary, fontWeight: '700' }}>Login</Text>
          </Text>
        </TouchableOpacity>
      </ScrollView>
    </SafeAreaView>
  );
};

// ──────────────────────────────────────────────────────────────
//  QUESTION 4 — API 1: Home Screen (TheMealDB)
// ──────────────────────────────────────────────────────────────
const HomeScreen = ({ navigation }) => {
  const [meals, setMeals]         = useState([]);
  const [loading, setLoading]     = useState(false);
  const [search, setSearch]       = useState('');
  const [refreshing, setRefresh]  = useState(false);
  const [activeTag, setActiveTag] = useState('chicken');

  const TAGS = ['chicken', 'beef', 'pasta', 'seafood', 'dessert', 'vegetarian'];

  const fetchMeals = async (q) => {
    setLoading(true);
    try {
      const res  = await fetch(`https://www.themealdb.com/api/json/v1/1/search.php?s=${q}`);
      const data = await res.json();
      if (!res.ok) throw new Error('Network error');
      setMeals(data.meals || []);
    } catch { Alert.alert('❌ Error', 'Could not fetch meals. Check your internet.'); }
    finally   { setLoading(false); }
  };

  useEffect(() => { fetchMeals('chicken'); }, []);

  const onTagPress = (tag) => { setActiveTag(tag); setSearch(''); fetchMeals(tag); };
  const onSearch   = () => { if (search.trim()) { setActiveTag(''); fetchMeals(search.trim()); } };
  const onRefresh  = async () => { setRefresh(true); await fetchMeals(activeTag || 'chicken'); setRefresh(false); };

  return (
    <SafeAreaView style={{ flex: 1, backgroundColor: C.dark }}>
      <StatusBar barStyle="light-content" backgroundColor={C.dark} />

      {/* Custom Header */}
      <View style={{ paddingHorizontal: 20, paddingTop: 16, paddingBottom: 4 }}>
        <View style={{ flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center' }}>
          <View>
            <Text style={{ color: C.muted, fontSize: 13 }}>Good day! 👋</Text>
            <Text style={{ color: C.text, fontSize: 24, fontWeight: '800' }}>What's for lunch?</Text>
          </View>
          <View style={{ width: 44, height: 44, borderRadius: 22, backgroundColor: C.primary,
            justifyContent: 'center', alignItems: 'center' }}>
            <Text style={{ fontSize: 22 }}>🍔</Text>
          </View>
        </View>

        <SearchBar value={search} onChangeText={setSearch} placeholder="Search any meal..." />
        <TouchableOpacity onPress={onSearch} style={{
          backgroundColor: C.primary, borderRadius: 12, padding: 12,
          alignItems: 'center', marginBottom: 10,
        }}>
          <Text style={{ color: C.white, fontWeight: '700' }}>Search</Text>
        </TouchableOpacity>

        {/* Category Tags */}
        <ScrollView horizontal showsHorizontalScrollIndicator={false} style={{ marginBottom: 10 }}>
          {TAGS.map(tag => (
            <TouchableOpacity key={tag} onPress={() => onTagPress(tag)}
              style={{
                backgroundColor: activeTag === tag ? C.primary : C.surface,
                borderRadius: 20, paddingHorizontal: 16, paddingVertical: 8,
                marginRight: 8, borderWidth: 1,
                borderColor: activeTag === tag ? C.primary : C.border,
              }}>
              <Text style={{ color: activeTag === tag ? C.white : C.muted,
                fontWeight: '600', textTransform: 'capitalize', fontSize: 13 }}>
                {tag}
              </Text>
            </TouchableOpacity>
          ))}
        </ScrollView>
      </View>

      {loading
        ? <View style={{ flex: 1, justifyContent: 'center', alignItems: 'center' }}>
            <ActivityIndicator color={C.primary} size="large" />
            <Text style={{ color: C.muted, marginTop: 14 }}>Loading meals...</Text>
          </View>
        : <FlatList
            data={meals}
            keyExtractor={i => i.idMeal}
            renderItem={({ item }) => (
              <FoodCard item={item} onPress={(meal, price) =>
                navigation.navigate('FoodDetail', { meal, price })} />
            )}
            contentContainerStyle={{ paddingHorizontal: 20, paddingTop: 4, paddingBottom: 20 }}
            refreshControl={<RefreshControl refreshing={refreshing} onRefresh={onRefresh} tintColor={C.primary} />}
            ListEmptyComponent={
              <View style={{ alignItems: 'center', marginTop: 60 }}>
                <Text style={{ fontSize: 50 }}>🍽️</Text>
                <Text style={{ color: C.muted, marginTop: 16, fontSize: 16 }}>No meals found</Text>
                <Text style={{ color: C.muted, fontSize: 13 }}>Try a different search term</Text>
              </View>
            }
          />
      }
    </SafeAreaView>
  );
};

// ──────────────────────────────────────────────────────────────
//  Food Detail Screen (Question 4 — Detail View + Fav toggle)
// ──────────────────────────────────────────────────────────────
const FoodDetailScreen = ({ route, navigation }) => {
  const { meal, price } = route.params;
  const [isFav, setIsFav] = useState(false);

  useEffect(() => {
    loadFavs().then(favs => setIsFav(favs.some(f => f.idMeal === meal.idMeal)));
  }, []);

  const toggleFav = async () => {
    const favs = await loadFavs();
    let updated;
    if (isFav) {
      updated = favs.filter(f => f.idMeal !== meal.idMeal);
      Alert.alert('💔 Removed', 'Removed from favorites');
    } else {
      updated = [...favs, { ...meal, price }];
      Alert.alert('❤️ Saved!', 'Added to your favorites');
    }
    await storeFavs(updated);
    setIsFav(!isFav);
  };

  return (
    <SafeAreaView style={{ flex: 1, backgroundColor: C.dark }}>
      <ScrollView>
        <View style={{ position: 'relative' }}>
          <Image source={{ uri: meal.strMealThumb }} style={{ width: '100%', height: 300 }} />
          {/* Gradient overlay simulation */}
          <View style={{ position: 'absolute', bottom: 0, left: 0, right: 0, height: 80,
            backgroundColor: 'rgba(13,17,23,0.7)' }} />
          <TouchableOpacity onPress={() => navigation.goBack()}
            style={{ position: 'absolute', top: 16, left: 16,
              backgroundColor: 'rgba(0,0,0,0.6)', borderRadius: 22, padding: 9 }}>
            <Ionicons name="arrow-back" size={22} color={C.white} />
          </TouchableOpacity>
          <TouchableOpacity onPress={toggleFav}
            style={{ position: 'absolute', top: 16, right: 16,
              backgroundColor: 'rgba(0,0,0,0.6)', borderRadius: 22, padding: 9 }}>
            <Ionicons name={isFav ? 'heart' : 'heart-outline'} size={22}
              color={isFav ? C.danger : C.white} />
          </TouchableOpacity>
        </View>

        <View style={{ padding: 22 }}>
          <Text style={{ color: C.text, fontSize: 26, fontWeight: '800', lineHeight: 32 }}>
            {meal.strMeal}
          </Text>
          <View style={{ flexDirection: 'row', justifyContent: 'space-between',
            alignItems: 'center', marginTop: 10, marginBottom: 20 }}>
            <Text style={{ color: C.muted, fontSize: 14 }}>
              {meal.strCategory} • {meal.strArea}
            </Text>
            <Text style={{ color: C.primary, fontSize: 24, fontWeight: '900' }}>${price}</Text>
          </View>

          {/* Quick Stats */}
          <View style={{ flexDirection: 'row', gap: 10, marginBottom: 24 }}>
            {[
              { icon: '⏱', val: '30 min', label: 'Delivery' },
              { icon: '⭐', val: '4.8', label: 'Rating' },
              { icon: '🔥', val: '320 cal', label: 'Calories' },
              { icon: '🌍', val: meal.strArea, label: 'Origin' },
            ].map((s, i) => (
              <View key={i} style={{ flex: 1, backgroundColor: C.surface, borderRadius: 14,
                padding: 12, alignItems: 'center', borderWidth: 1, borderColor: C.border }}>
                <Text style={{ fontSize: 20 }}>{s.icon}</Text>
                <Text style={{ color: C.primary, fontWeight: '800', fontSize: 13, marginTop: 4 }}>{s.val}</Text>
                <Text style={{ color: C.muted, fontSize: 10, marginTop: 2 }}>{s.label}</Text>
              </View>
            ))}
          </View>

          <Text style={{ color: C.text, fontSize: 18, fontWeight: '700', marginBottom: 12 }}>
            Instructions
          </Text>
          <Text style={{ color: C.muted, lineHeight: 24, fontSize: 14 }}>
            {(meal.strInstructions || 'No instructions available.').slice(0, 500)}
            {meal.strInstructions?.length > 500 ? '...' : ''}
          </Text>

          <AppButton title="❤️  Add to Favorites" onPress={toggleFav}
            style={{ marginTop: 24 }} outline={isFav} />
        </View>
      </ScrollView>
    </SafeAreaView>
  );
};

// ──────────────────────────────────────────────────────────────
//  QUESTION 4 — API 2: Restaurants Screen (DummyJSON)
// ──────────────────────────────────────────────────────────────
const RestaurantsScreen = () => {
  const [restaurants, setRestaurants] = useState([]);
  const [loading, setLoading]         = useState(false);
  const [search, setSearch]           = useState('');
  const [refreshing, setRefresh]      = useState(false);

  const CATS  = ['Italian', 'Chinese', 'Desi', 'Mexican', 'Fast Food', 'BBQ', 'Sushi', 'Thai'];
  const HOURS = ['8am–10pm', '9am–11pm', '10am–9pm', '7am–8pm', '24 Hours', '11am–11pm'];
  const EMOJIS= ['🍕','🥢','🍛','🌮','🍔','🔥','🍣','🌶️'];

  const fetchRestaurants = async () => {
    setLoading(true);
    try {
      const res  = await fetch('https://dummyjson.com/users?limit=24&select=id,firstName,lastName,address,image');
      const data = await res.json();
      if (!res.ok) throw new Error('Failed');
      const mapped = data.users.map((u, i) => ({
        id: u.id,
        name: `${CATS[i % CATS.length]} Kitchen by ${u.firstName}`,
        address: `${u.address.address}, ${u.address.city}`,
        rating: (3.5 + (u.id % 15) / 10).toFixed(1),
        hours: HOURS[i % HOURS.length],
        category: CATS[i % CATS.length],
        emoji: EMOJIS[i % EMOJIS.length],
        reviews: 50 + (u.id * 7 % 200),
      }));
      setRestaurants(mapped);
    } catch { Alert.alert('❌ Error', 'Could not load restaurants'); }
    finally   { setLoading(false); }
  };

  useEffect(() => { fetchRestaurants(); }, []);

  const onRefresh = async () => { setRefresh(true); await fetchRestaurants(); setRefresh(false); };

  const filtered = search.trim()
    ? restaurants.filter(r =>
        r.name.toLowerCase().includes(search.toLowerCase()) ||
        r.category.toLowerCase().includes(search.toLowerCase()) ||
        r.address.toLowerCase().includes(search.toLowerCase())
      )
    : restaurants;

  const RestCard = ({ item }) => (
    <View style={{
      backgroundColor: C.card, borderRadius: 18, marginBottom: 14,
      padding: 16, flexDirection: 'row', alignItems: 'center',
      borderWidth: 1, borderColor: C.border,
    }}>
      <View style={{
        width: 64, height: 64, borderRadius: 32, backgroundColor: C.surface,
        justifyContent: 'center', alignItems: 'center', marginRight: 14,
        borderWidth: 1, borderColor: C.primary,
      }}>
        <Text style={{ fontSize: 30 }}>{item.emoji}</Text>
      </View>
      <View style={{ flex: 1 }}>
        <Text style={{ color: C.text, fontWeight: '700', fontSize: 15 }} numberOfLines={1}>
          {item.name}
        </Text>
        <Text style={{ color: C.muted, fontSize: 12, marginTop: 3 }}>📍 {item.address}</Text>
        <Text style={{ color: C.muted, fontSize: 12, marginTop: 1 }}>🕐 {item.hours}</Text>
        <View style={{ flexDirection: 'row', alignItems: 'center', marginTop: 5 }}>
          <Ionicons name="star" size={13} color="#FFD700" />
          <Text style={{ color: '#FFD700', fontWeight: '700', fontSize: 13, marginLeft: 3 }}>
            {item.rating}
          </Text>
          <Text style={{ color: C.muted, fontSize: 12, marginLeft: 6 }}>
            ({item.reviews} reviews) • {item.category}
          </Text>
        </View>
      </View>
    </View>
  );

  return (
    <SafeAreaView style={{ flex: 1, backgroundColor: C.dark }}>
      <View style={{ paddingHorizontal: 20, paddingTop: 16, paddingBottom: 4 }}>
        <Text style={{ color: C.text, fontSize: 24, fontWeight: '800' }}>Restaurants 📍</Text>
        <Text style={{ color: C.muted, fontSize: 13, marginTop: 2, marginBottom: 2 }}>
          {restaurants.length} restaurants nearby
        </Text>
        <SearchBar value={search} onChangeText={setSearch} placeholder="Search restaurants..." />
      </View>

      {loading
        ? <View style={{ flex: 1, justifyContent: 'center', alignItems: 'center' }}>
            <ActivityIndicator color={C.primary} size="large" />
            <Text style={{ color: C.muted, marginTop: 14 }}>Finding restaurants...</Text>
          </View>
        : <FlatList
            data={filtered}
            keyExtractor={i => String(i.id)}
            renderItem={({ item }) => <RestCard item={item} />}
            contentContainerStyle={{ paddingHorizontal: 20, paddingTop: 4, paddingBottom: 20 }}
            refreshControl={<RefreshControl refreshing={refreshing} onRefresh={onRefresh} tintColor={C.primary} />}
            ListEmptyComponent={
              <View style={{ alignItems: 'center', marginTop: 60 }}>
                <Text style={{ fontSize: 50 }}>🏪</Text>
                <Text style={{ color: C.muted, marginTop: 16, fontSize: 16 }}>No restaurants found</Text>
              </View>
            }
          />
      }
    </SafeAreaView>
  );
};

// ──────────────────────────────────────────────────────────────
//  QUESTION 2 — Orders Screen (Firebase Firestore)
// ──────────────────────────────────────────────────────────────
const OrdersScreen = () => {
  const { token, user } = useAuth();
  const [orders, setOrders]       = useState([]);
  const [loading, setLoading]     = useState(false);
  const [modal, setModal]         = useState(false);
  const [form, setForm]           = useState({ foodName: '', quantity: '1', price: '' });

  // Each user gets their own Firestore collection
  const COLLECTION = `orders_${user?.localId || 'guest'}`;

  const fetchOrders = async () => {
    setLoading(true);
    try {
      const docs = await fsGetDocs(COLLECTION, token);
      setOrders(docs);
    } catch (e) { Alert.alert('❌ Error', e.message); }
    finally { setLoading(false); }
  };

  useEffect(() => { fetchOrders(); }, []);

  const placeOrder = async () => {
    if (!form.foodName.trim()) return Alert.alert('⚠️ Error', 'Enter a food name');
    if (!form.quantity || isNaN(form.quantity)) return Alert.alert('⚠️ Error', 'Enter valid quantity');
    if (!form.price || isNaN(form.price)) return Alert.alert('⚠️ Error', 'Enter valid price');

    try {
      await fsAddDoc(COLLECTION, {
        foodName:  form.foodName.trim(),
        quantity:  form.quantity,
        price:     parseFloat(form.price),
        orderTime: new Date().toLocaleString(),
        status:    'Confirmed',
        userId:    user?.localId || 'guest',
      }, token);
      Alert.alert('✅ Order Placed!', `${form.foodName} order is confirmed!`);
      setForm({ foodName: '', quantity: '1', price: '' });
      setModal(false);
      fetchOrders();
    } catch (e) { Alert.alert('❌ Failed', e.message); }
  };

  const deleteOrder = (order) => {
    Alert.alert('🗑️ Delete Order', `Remove "${order.foodName}"?`, [
      { text: 'Cancel', style: 'cancel' },
      { text: 'Delete', style: 'destructive', onPress: async () => {
        try {
          await fsDeleteDoc(order._docName, token);
          setOrders(prev => prev.filter(o => o._docName !== order._docName));
          Alert.alert('✅ Deleted', 'Order removed');
        } catch (e) { Alert.alert('❌ Error', e.message); }
      }},
    ]);
  };

  const OrderCard = ({ item }) => (
    <View style={{
      backgroundColor: C.card, borderRadius: 18, marginBottom: 14,
      padding: 18, borderWidth: 1, borderColor: C.border,
    }}>
      <View style={{ flexDirection: 'row', justifyContent: 'space-between', alignItems: 'flex-start' }}>
        <View style={{ flex: 1, marginRight: 12 }}>
          <Text style={{ color: C.text, fontWeight: '700', fontSize: 17 }}>{item.foodName}</Text>
          <Text style={{ color: C.muted, fontSize: 13, marginTop: 4 }}>
            Quantity: {item.quantity}
          </Text>
          <Text style={{ color: C.primary, fontSize: 17, fontWeight: '800', marginTop: 4 }}>
            ${parseFloat(item.price || 0).toFixed(2)}
          </Text>
          <Text style={{ color: C.muted, fontSize: 11, marginTop: 6 }}>🕐 {item.orderTime}</Text>
        </View>
        <View style={{ alignItems: 'flex-end', gap: 12 }}>
          <View style={{
            backgroundColor: C.success + '25', borderRadius: 10,
            paddingHorizontal: 10, paddingVertical: 5,
          }}>
            <Text style={{ color: C.success, fontSize: 12, fontWeight: '700' }}>
              {item.status || 'Confirmed'}
            </Text>
          </View>
          <TouchableOpacity onPress={() => deleteOrder(item)}>
            <Ionicons name="trash-outline" size={22} color={C.danger} />
          </TouchableOpacity>
        </View>
      </View>
    </View>
  );

  return (
    <SafeAreaView style={{ flex: 1, backgroundColor: C.dark }}>

      {/* Place Order Modal */}
      <Modal visible={modal} transparent animationType="slide">
        <View style={{ flex: 1, backgroundColor: 'rgba(0,0,0,0.75)', justifyContent: 'flex-end' }}>
          <View style={{
            backgroundColor: C.card, borderTopLeftRadius: 28, borderTopRightRadius: 28,
            padding: 28, borderWidth: 1, borderColor: C.border,
          }}>
            <Text style={{ color: C.text, fontSize: 22, fontWeight: '800', marginBottom: 6 }}>
              🛒 Place New Order
            </Text>
            <Text style={{ color: C.muted, marginBottom: 24 }}>Fill in the order details below</Text>

            {[
              { label: 'Food Name',  key: 'foodName', placeholder: 'e.g. Chicken Biryani', kbType: 'default' },
              { label: 'Quantity',   key: 'quantity', placeholder: '1',                    kbType: 'numeric'     },
              { label: 'Price ($)',  key: 'price',    placeholder: '12.99',                kbType: 'decimal-pad' },
            ].map(f => (
              <View key={f.key}>
                <Text style={{ color: C.muted, fontSize: 13, marginBottom: 8, marginTop: 10 }}>
                  {f.label}
                </Text>
                <TextInput
                  value={form[f.key]}
                  onChangeText={v => setForm(p => ({ ...p, [f.key]: v }))}
                  keyboardType={f.kbType}
                  placeholder={f.placeholder} placeholderTextColor={C.muted}
                  style={inp}
                />
              </View>
            ))}

            <View style={{ flexDirection: 'row', gap: 12, marginTop: 24 }}>
              <AppButton title="Cancel" onPress={() => setModal(false)} outline style={{ flex: 1 }} />
              <AppButton title="Confirm Order" onPress={placeOrder} style={{ flex: 1 }} />
            </View>
          </View>
        </View>
      </Modal>

      <View style={{ paddingHorizontal: 20, paddingTop: 16, paddingBottom: 4 }}>
        <View style={{ flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center' }}>
          <View>
            <Text style={{ color: C.text, fontSize: 24, fontWeight: '800' }}>My Orders 📦</Text>
            <Text style={{ color: C.muted, fontSize: 13, marginTop: 2 }}>
              {orders.length} order{orders.length !== 1 ? 's' : ''}
            </Text>
          </View>
          <TouchableOpacity onPress={() => setModal(true)} style={{
            backgroundColor: C.primary, borderRadius: 14,
            paddingHorizontal: 18, paddingVertical: 11,
          }}>
            <Text style={{ color: C.white, fontWeight: '700', fontSize: 15 }}>+ Order</Text>
          </TouchableOpacity>
        </View>
      </View>

      {loading
        ? <View style={{ flex: 1, justifyContent: 'center', alignItems: 'center' }}>
            <ActivityIndicator color={C.primary} size="large" />
            <Text style={{ color: C.muted, marginTop: 14 }}>Loading orders...</Text>
          </View>
        : <FlatList
            data={orders}
            keyExtractor={(item, idx) => item._docName || String(idx)}
            renderItem={({ item }) => <OrderCard item={item} />}
            contentContainerStyle={{ paddingHorizontal: 20, paddingTop: 12, paddingBottom: 20 }}
            onRefresh={fetchOrders} refreshing={loading}
            ListEmptyComponent={
              <View style={{ alignItems: 'center', marginTop: 60 }}>
                <Text style={{ fontSize: 60 }}>📭</Text>
                <Text style={{ color: C.text, fontSize: 20, fontWeight: '700', marginTop: 20 }}>No orders yet</Text>
                <Text style={{ color: C.muted, fontSize: 14, marginTop: 8 }}>
                  Tap "+ Order" to place your first order
                </Text>
              </View>
            }
          />
      }
    </SafeAreaView>
  );
};

// ──────────────────────────────────────────────────────────────
//  QUESTION 3 — Favorites Screen (AsyncStorage)
// ──────────────────────────────────────────────────────────────
const FavoritesScreen = () => {
  const [favorites, setFavorites] = useState([]);
  const [loading, setLoading]     = useState(true);

  const refreshFavs = async () => {
    setLoading(true);
    const favs = await loadFavs();
    setFavorites(favs);
    setLoading(false);
  };

  useEffect(() => { refreshFavs(); }, []);

  const removeFav = async (idMeal) => {
    Alert.alert('Remove Favorite', 'Remove this item from favorites?', [
      { text: 'Cancel', style: 'cancel' },
      { text: 'Remove', style: 'destructive', onPress: async () => {
        const updated = favorites.filter(f => f.idMeal !== idMeal);
        await storeFavs(updated);
        setFavorites(updated);
        Alert.alert('✅ Removed', 'Item removed from favorites');
      }},
    ]);
  };

  const clearAll = () => {
    if (favorites.length === 0) return Alert.alert('ℹ️', 'No favorites to clear');
    Alert.alert('Clear All Favorites', 'This will remove all saved favorites. Continue?', [
      { text: 'Cancel', style: 'cancel' },
      { text: 'Clear All', style: 'destructive', onPress: async () => {
        await storeFavs([]);
        setFavorites([]);
        Alert.alert('✅ Cleared', 'All favorites removed');
      }},
    ]);
  };

  const FavCard = ({ item }) => (
    <View style={{
      backgroundColor: C.card, borderRadius: 18, marginBottom: 14,
      flexDirection: 'row', overflow: 'hidden',
      borderWidth: 1, borderColor: C.border,
    }}>
      <Image source={{ uri: item.strMealThumb }} style={{ width: 105, height: 105 }} resizeMode="cover" />
      <View style={{ flex: 1, padding: 14, justifyContent: 'space-between' }}>
        <View>
          <Text style={{ color: C.text, fontWeight: '700', fontSize: 15 }} numberOfLines={2}>
            {item.strMeal}
          </Text>
          <Text style={{ color: C.muted, fontSize: 12, marginTop: 3 }}>
            {item.strCategory} • {item.strArea}
          </Text>
          <Text style={{ color: C.primary, fontWeight: '800', fontSize: 16, marginTop: 6 }}>
            ${item.price}
          </Text>
        </View>
        <TouchableOpacity onPress={() => removeFav(item.idMeal)}
          style={{ flexDirection: 'row', alignItems: 'center', alignSelf: 'flex-start' }}>
          <Ionicons name="heart" size={15} color={C.danger} />
          <Text style={{ color: C.danger, fontSize: 12, marginLeft: 4, fontWeight: '600' }}>
            Remove
          </Text>
        </TouchableOpacity>
      </View>
    </View>
  );

  return (
    <SafeAreaView style={{ flex: 1, backgroundColor: C.dark }}>
      <View style={{ paddingHorizontal: 20, paddingTop: 16, paddingBottom: 4 }}>
        <View style={{ flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center' }}>
          <View>
            <Text style={{ color: C.text, fontSize: 24, fontWeight: '800' }}>Favorites ❤️</Text>
            <Text style={{ color: C.muted, fontSize: 13, marginTop: 2 }}>
              {favorites.length} saved item{favorites.length !== 1 ? 's' : ''} · stored locally
            </Text>
          </View>
          <TouchableOpacity onPress={clearAll}>
            <Text style={{ color: C.danger, fontWeight: '700', fontSize: 14 }}>Clear All</Text>
          </TouchableOpacity>
        </View>
      </View>

      {loading
        ? <View style={{ flex: 1, justifyContent: 'center', alignItems: 'center' }}>
            <ActivityIndicator color={C.primary} size="large" />
          </View>
        : <FlatList
            data={favorites}
            keyExtractor={i => i.idMeal}
            renderItem={({ item }) => <FavCard item={item} />}
            contentContainerStyle={{ paddingHorizontal: 20, paddingTop: 12, paddingBottom: 20 }}
            onRefresh={refreshFavs} refreshing={loading}
            ListEmptyComponent={
              <View style={{ alignItems: 'center', marginTop: 60 }}>
                <Text style={{ fontSize: 60 }}>💔</Text>
                <Text style={{ color: C.text, fontSize: 20, fontWeight: '700', marginTop: 20 }}>
                  No favorites yet
                </Text>
                <Text style={{ color: C.muted, fontSize: 14, marginTop: 8, textAlign: 'center' }}>
                  Browse meals and tap ❤️ on any{'\n'}food item to save it here
                </Text>
              </View>
            }
          />
      }
    </SafeAreaView>
  );
};

// ──────────────────────────────────────────────────────────────
//  QUESTION 1 — Dashboard / Profile Screen
// ──────────────────────────────────────────────────────────────
const ProfileScreen = () => {
  const { user, logout } = useAuth();
  const [favCount, setFavCount] = useState(0);

  useEffect(() => {
    loadFavs().then(f => setFavCount(f.length));
  }, []);

  const displayName = user?.displayName || user?.email?.split('@')[0] || 'User';
  const initials    = displayName.split(' ').map(w => w[0]).join('').slice(0,2).toUpperCase();

  const handleLogout = () => {
    Alert.alert('Logout', 'Are you sure you want to logout?', [
      { text: 'Cancel', style: 'cancel' },
      { text: 'Logout', style: 'destructive', onPress: logout },
    ]);
  };

  return (
    <SafeAreaView style={{ flex: 1, backgroundColor: C.dark }}>
      <ScrollView contentContainerStyle={{ padding: 24, paddingTop: 30 }}>

        {/* Profile Header */}
        <View style={{ alignItems: 'center', marginBottom: 32 }}>
          <View style={{
            width: 96, height: 96, borderRadius: 48, backgroundColor: C.primary,
            justifyContent: 'center', alignItems: 'center', marginBottom: 16,
            borderWidth: 3, borderColor: C.secondary,
          }}>
            <Text style={{ color: C.white, fontSize: 36, fontWeight: '800' }}>{initials}</Text>
          </View>
          <Text style={{ color: C.text, fontSize: 24, fontWeight: '800' }}>{displayName}</Text>
          <Text style={{ color: C.muted, fontSize: 14, marginTop: 4 }}>{user?.email}</Text>
          <View style={{
            backgroundColor: C.success + '20', borderRadius: 20,
            paddingHorizontal: 14, paddingVertical: 6, marginTop: 10,
            borderWidth: 1, borderColor: C.success + '40',
          }}>
            <Text style={{ color: C.success, fontSize: 12, fontWeight: '700' }}>✓ Verified Account</Text>
          </View>
        </View>

        {/* Stats Row */}
        <View style={{ flexDirection: 'row', gap: 12, marginBottom: 28 }}>
          {[
            { label: 'Favorites', value: favCount, icon: '❤️' },
            { label: 'Orders',    value: '–',      icon: '📦' },
            { label: 'Reviews',   value: '12',     icon: '⭐' },
          ].map((s, i) => (
            <View key={i} style={{
              flex: 1, backgroundColor: C.card, borderRadius: 18,
              padding: 18, alignItems: 'center',
              borderWidth: 1, borderColor: C.border,
            }}>
              <Text style={{ fontSize: 28 }}>{s.icon}</Text>
              <Text style={{ color: C.text, fontSize: 24, fontWeight: '800', marginTop: 8 }}>
                {s.value}
              </Text>
              <Text style={{ color: C.muted, fontSize: 12, marginTop: 2 }}>{s.label}</Text>
            </View>
          ))}
        </View>

        {/* Account Info */}
        <View style={{
          backgroundColor: C.card, borderRadius: 18, padding: 22,
          marginBottom: 20, borderWidth: 1, borderColor: C.border,
        }}>
          <Text style={{ color: C.text, fontSize: 17, fontWeight: '700', marginBottom: 18 }}>
            Account Information
          </Text>
          {[
            { icon: 'mail-outline',            label: 'Email',   value: user?.email || '—' },
            { icon: 'person-outline',          label: 'Name',    value: displayName },
            { icon: 'shield-checkmark-outline',label: 'User ID', value: (user?.localId || '').slice(0, 14) + '...' },
            { icon: 'time-outline',            label: 'Member Since', value: 'Jan 2025' },
          ].map((row, i) => (
            <View key={i} style={{
              flexDirection: 'row', alignItems: 'center',
              borderTopWidth: i > 0 ? 1 : 0, borderColor: C.border,
              paddingTop: i > 0 ? 16 : 0, marginTop: i > 0 ? 16 : 0,
            }}>
              <View style={{
                width: 38, height: 38, borderRadius: 19,
                backgroundColor: C.primary + '20', justifyContent: 'center', alignItems: 'center',
              }}>
                <Ionicons name={row.icon} size={18} color={C.primary} />
              </View>
              <View style={{ marginLeft: 14 }}>
                <Text style={{ color: C.muted, fontSize: 12 }}>{row.label}</Text>
                <Text style={{ color: C.text, fontSize: 14, fontWeight: '500', marginTop: 2 }}>
                  {row.value}
                </Text>
              </View>
            </View>
          ))}
        </View>

        <AppButton title="🚪  Logout" onPress={handleLogout} danger />

        <Text style={{ color: C.muted, fontSize: 11, textAlign: 'center', marginTop: 20 }}>
          QuickBite v1.0 • COMSATS University Attock
        </Text>
      </ScrollView>
    </SafeAreaView>
  );
};

// ──────────────────────────────────────────────────────────────
//  AUTH PROVIDER
// ──────────────────────────────────────────────────────────────
const AuthProvider = ({ children }) => {
  const [user, setUser]   = useState(undefined); // undefined = still loading from storage
  const [token, setToken] = useState(null);

  // Restore session on app launch
  useEffect(() => {
    AsyncStorage.getItem('@qb_session').then(val => {
      if (val) {
        const parsed = JSON.parse(val);
        setUser(parsed);
        setToken(parsed.idToken);
      } else {
        setUser(null);
      }
    });
  }, []);

  const login = async (data) => {
    await AsyncStorage.setItem('@qb_session', JSON.stringify(data));
    setUser(data);
    setToken(data.idToken);
  };

  const logout = async () => {
    await AsyncStorage.removeItem('@qb_session');
    setUser(null);
    setToken(null);
  };

  return (
    <AuthContext.Provider value={{ user, token, login, logout }}>
      {children}
    </AuthContext.Provider>
  );
};

// ──────────────────────────────────────────────────────────────
//  NAVIGATION  (Question 5 — Bottom Tabs + Stack)
// ──────────────────────────────────────────────────────────────
const Stack    = createNativeStackNavigator();
const Tab      = createBottomTabNavigator();
const AuthNav  = createNativeStackNavigator();

const AuthNavigator = () => (
  <AuthNav.Navigator screenOptions={{ headerShown: false, animation: 'slide_from_right' }}>
    <AuthNav.Screen name="Welcome" component={WelcomeScreen} />
    <AuthNav.Screen name="Login"   component={LoginScreen}   />
    <AuthNav.Screen name="Signup"  component={SignupScreen}  />
  </AuthNav.Navigator>
);

const TAB_ICONS = {
  Home:        'fast-food-outline',
  Restaurants: 'storefront-outline',
  Orders:      'receipt-outline',
  Favorites:   'heart-outline',
  Profile:     'person-outline',
};

const MainTabs = () => (
  <Tab.Navigator
    screenOptions={({ route }) => ({
      headerShown: false,
      tabBarStyle: {
        backgroundColor: C.card, borderTopColor: C.border,
        borderTopWidth: 1, height: 68, paddingBottom: 12, paddingTop: 8,
      },
      tabBarActiveTintColor:   C.primary,
      tabBarInactiveTintColor: C.muted,
      tabBarLabelStyle: { fontSize: 11, fontWeight: '600' },
      tabBarIcon: ({ color, focused }) => (
        <Ionicons
          name={focused ? TAB_ICONS[route.name].replace('-outline','') : TAB_ICONS[route.name]}
          size={23}
          color={color}
        />
      ),
    })}
  >
    <Tab.Screen name="Home"        component={HomeScreen}        />
    <Tab.Screen name="Restaurants" component={RestaurantsScreen} />
    <Tab.Screen name="Orders"      component={OrdersScreen}      />
    <Tab.Screen name="Favorites"   component={FavoritesScreen}   />
    <Tab.Screen name="Profile"     component={ProfileScreen}     />
  </Tab.Navigator>
);

const AppNavigator = () => {
  const { user } = useAuth();

  // Splash / loading state while checking stored session
  if (user === undefined) {
    return (
      <View style={{ flex: 1, backgroundColor: C.dark, justifyContent: 'center', alignItems: 'center' }}>
        <StatusBar barStyle="light-content" backgroundColor={C.dark} />
        <View style={{
          width: 110, height: 110, borderRadius: 55, backgroundColor: C.primary,
          justifyContent: 'center', alignItems: 'center', marginBottom: 20,
          shadowColor: C.primary, shadowOpacity: 0.5, shadowRadius: 30, elevation: 12,
        }}>
          <Text style={{ fontSize: 56 }}>🍔</Text>
        </View>
        <Text style={{ color: C.text, fontSize: 30, fontWeight: '900', letterSpacing: -1 }}>
          QuickBite
        </Text>
        <ActivityIndicator color={C.primary} size="large" style={{ marginTop: 32 }} />
      </View>
    );
  }

  return (
    <Stack.Navigator screenOptions={{ headerShown: false }}>
      {user ? (
        <>
          <Stack.Screen name="MainTabs"   component={MainTabs} />
          <Stack.Screen name="FoodDetail" component={FoodDetailScreen}
            options={{ animation: 'slide_from_right' }} />
        </>
      ) : (
        <Stack.Screen name="Auth" component={AuthNavigator} />
      )}
    </Stack.Navigator>
  );
};

// ──────────────────────────────────────────────────────────────
//  ROOT
// ──────────────────────────────────────────────────────────────
export default function App() {
  return (
    <AuthProvider>
      <NavigationContainer>
        <AppNavigator />
      </NavigationContainer>
    </AuthProvider>
  );
}