import { useRouter } from 'expo-router'; // Herramienta de navegación moderna de Expo
import { useState } from 'react';
import { Alert, StyleSheet, Text, TextInput, TouchableOpacity, View } from 'react-native';
import { supabase } from '../../lib/supabase'; // ⚠️ Asegúrate de ajustar la ruta si tu archivo está en src/app/index.tsx (usa ../../lib/supabase)

export default function LoginScreen() {
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [cargando, setCargando] = useState(false);
  const router = useRouter(); // Lo usamos para cambiar de pantalla

  const iniciarSesion = async () => {
    if (!email.trim() || !password.trim()) {
      Alert.alert('Campos incompletos', 'Ingresa tu correo y contraseña.');
      return;
    }

    setCargando(true);

    try {
      // 1. Autenticar con Supabase Auth
      const { data: authData, error: authError } = await supabase.auth.signInWithPassword({
        email: email,
        password: password,
      });

      if (authError) {
        Alert.alert('Error', authError.message);
        setCargando(false);
        return;
      }

      // 2. Obtener los datos del perfil (nombre y rol) desde la tabla 'usuarios'
      if (authData.user) {
        const { data: usuarioData, error: dbError } = await supabase
          .from('usuarios')
          .select('nombre, perfil')
          .eq('id', authData.user.id)
          .single();

        const nombreUser = usuarioData?.nombre || 'Usuario';
        const perfilUser = usuarioData?.perfil || 'Cliente';

        if (dbError) {
          console.log('Aviso al obtener datos adicionales:', dbError.message);
        }

        // Mostramos la alerta de bienvenida con los datos recuperados
        Alert.alert('¡Bienvenido!', `Hola ${nombreUser}, entraste como ${perfilUser}`);

        // Redirigimos a la pantalla principal/home
        router.replace('/home' as any);
      }
    } catch (error) {
      Alert.alert('Error inesperado', 'Ocurrió un error al intentar iniciar sesión.');
      console.log('Error de Login:', error);
    } finally {
      setCargando(false);
    }
  };

  return (
    <View style={styles.container}>
      <Text style={styles.title}>StockVecino</Text>

      <TextInput
        style={styles.input}
        placeholder="Correo Electrónico"
        value={email}
        onChangeText={setEmail}
        keyboardType="email-address"
        autoCapitalize="none"
      />

      <TextInput
        style={styles.input}
        placeholder="Contraseña"
        value={password}
        onChangeText={setPassword}
        secureTextEntry
      />

      <TouchableOpacity 
        style={[styles.button, cargando && styles.buttonDisabled]} 
        onPress={iniciarSesion}
        disabled={cargando}
      >
        <Text style={styles.buttonText}>{cargando ? 'Iniciando...' : 'Iniciar Sesión'}</Text>
      </TouchableOpacity>

      <TouchableOpacity onPress={() => router.push('/registro' as any)}>
        <Text style={styles.linkText}>¿No tienes cuenta? Regístrate aquí</Text>
      </TouchableOpacity>
    </View>
  );
}

const styles = StyleSheet.create({
  container: { flex: 1, justifyContent: 'center', padding: 24, backgroundColor: '#ffffff' },
  title: { fontSize: 36, fontWeight: 'bold', marginBottom: 48, textAlign: 'center', color: '#1a1a1a' },
  input: { borderWidth: 1, borderColor: '#e0e0e0', padding: 16, borderRadius: 12, marginBottom: 16, fontSize: 16, backgroundColor: '#fafafa' },
  button: { backgroundColor: '#0056d2', padding: 18, borderRadius: 12, alignItems: 'center', marginTop: 16 },
  buttonDisabled: { backgroundColor: '#a0c4ff' },
  buttonText: { color: '#ffffff', fontSize: 16, fontWeight: 'bold' },
  linkText: { marginTop: 24, textAlign: 'center', color: '#0056d2', fontSize: 15, fontWeight: '500' }
});