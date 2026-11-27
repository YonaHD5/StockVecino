import * as ImagePicker from 'expo-image-picker';
import { router } from 'expo-router';
import { useState } from 'react';
import { ActivityIndicator, Alert, Button, Image, ScrollView, StyleSheet, Text, TextInput, View } from 'react-native';
import { supabase } from '../../lib/supabase';

// Configuración de Cloudinary (Servicio en la nube #2)
const CLOUDINARY_CLOUD_NAME = 'dbzdcqn4i';
const CLOUDINARY_UPLOAD_PRESET = 'stockvecino_preset'; // Debe ser "Unsigned" en Cloudinary

export default function HomeScreen() {
    const [codigo, setCodigo] = useState('');
    const [productoInfo, setProductoInfo] = useState<any>(null);
    const [fotoNubeUrl, setFotoNubeUrl] = useState<string | null>(null);
    const [subiendoFoto, setSubiendoFoto] = useState(false);

    // --- API 1: Catálogo de Open Food Facts ---
    const buscarProductoEnCatalogo = async () => {
        if (!codigo) {
            Alert.alert("Atención", "Por favor ingresa un código de barras.");
            return;
        }

        try {
            const respuesta = await fetch(`https://world.openfoodfacts.org/api/v0/product/${codigo}.json`);
            const datos = await respuesta.json();

            if (datos.status === 1) {
                const producto = datos.product;
                setProductoInfo({
                    nombre: producto.product_name || 'Sin nombre',
                    marca: producto.brands || 'Sin marca',
                    foto: producto.image_front_url
                });
                Alert.alert("¡Éxito!", "Producto encontrado en el catálogo global.");
            } else {
                Alert.alert("No encontrado", "El producto no existe en el catálogo.");
                setProductoInfo(null);
            }
        } catch (error) {
            console.error(error);
            Alert.alert("Error de red", "No se pudo conectar con la API de catálogo.");
        }
    };

    // --- API 3: Tipo de Cambio (Dólar a Pesos Mexicanos) ---
    const consultarPrecioDolar = async () => {
        try {
            const respuesta = await fetch('https://api.exchangerate-api.com/v4/latest/USD');
            const datos = await respuesta.json();
            const precioMXN = datos.rates.MXN;
            
            Alert.alert(
                "Tipo de Cambio (API 3)", 
                `💵 El precio del Dólar hoy es de: $${precioMXN} MXN\n\nÚtil para calcular costos de mercancía importada.`
            );
        } catch (error) {
            console.error(error);
            Alert.alert("Error", "No se pudo conectar con la API de divisas.");
        }
    };

    // --- NUBE 2: Subir Foto del Producto a Cloudinary (vía Base64 JSON) ---
    const seleccionarYSubirFoto = async () => {
        const permiso = await ImagePicker.requestMediaLibraryPermissionsAsync();
        if (!permiso.granted) {
            Alert.alert("Permiso denegado", "Necesitas dar permiso a la galería para subir fotos.");
            return;
        }

        const resultado = await ImagePicker.launchImageLibraryAsync({
            mediaTypes: ['images'],
            allowsEditing: true,
            quality: 0.6,
            base64: true, // Extrae la imagen en Base64 nativo
        });

        if (resultado.canceled || !resultado.assets[0].base64) return;

        setSubiendoFoto(true);
        try {
            const base64Img = `data:image/jpeg;base64,${resultado.assets[0].base64}`;

            const res = await fetch(`https://api.cloudinary.com/v1_1/${CLOUDINARY_CLOUD_NAME}/image/upload`, {
                method: 'POST',
                headers: {
                    'Content-Type': 'application/json',
                },
                body: JSON.stringify({
                    file: base64Img,
                    upload_preset: CLOUDINARY_UPLOAD_PRESET,
                }),
            });

            const data = await res.json();

            if (data.secure_url) {
                setFotoNubeUrl(data.secure_url);
                Alert.alert("¡Subida exitosa!", "La foto ya está alojada en la nube de Cloudinary.");
            } else {
                Alert.alert("Error en Cloudinary", data.error?.message || "Verifica que el preset 'stockvecino_preset' esté en modo Unsigned.");
            }
        } catch (error) {
            console.error(error);
            Alert.alert("Error de red", "No se pudo subir la imagen a Cloudinary.");
        } finally {
            setSubiendoFoto(false);
        }
    };

    const cerrarSesion = async () => {
        await supabase.auth.signOut();
        router.replace('/');
    };

    return (
        <ScrollView contentContainerStyle={styles.container}>
            <Text style={styles.titulo}>Nuevo Producto</Text>
            
            <Text style={styles.label}>Código de barras:</Text>
            <TextInput
                style={styles.input}
                placeholder="Ej. 7501055310883"
                value={codigo}
                onChangeText={setCodigo}
                keyboardType="numeric"
            />
            
            <View style={styles.botonesContainer}>
                <Button title="Buscar en Catálogo (API 1)" onPress={buscarProductoEnCatalogo} color="#0056b3" />
            </View>

            <View style={styles.botonesContainer}>
                <Button title="Consultar Dólar Hoy (API 3)" onPress={consultarPrecioDolar} color="#28a745" />
            </View>

            <View style={styles.botonesContainer}>
                <Button 
                    title={subiendoFoto ? "Subiendo a la nube..." : "Subir Foto Producto (Cloudinary)"} 
                    onPress={seleccionarYSubirFoto} 
                    color="#6f42c1" 
                    disabled={subiendoFoto}
                />
            </View>

            {subiendoFoto && <ActivityIndicator size="large" color="#6f42c1" style={{ marginVertical: 10 }} />}

            {fotoNubeUrl && (
                <View style={styles.tarjeta}>
                    <Text style={[styles.textoResaltado, { textAlign: 'center', color: '#6f42c1' }]}>
                        ☁️ Imagen alojada en Cloudinary:
                    </Text>
                    <Image source={{ uri: fotoNubeUrl }} style={styles.imagen} />
                    <Text style={{ fontSize: 11, color: '#666', textAlign: 'center', marginTop: 8 }} numberOfLines={2}>
                        {fotoNubeUrl}
                    </Text>
                </View>
            )}

            {productoInfo && (
                <View style={styles.tarjeta}>
                    <Text style={styles.textoResaltado}>Nombre: <Text style={styles.textoNormal}>{productoInfo.nombre}</Text></Text>
                    <Text style={styles.textoResaltado}>Marca: <Text style={styles.textoNormal}>{productoInfo.marca}</Text></Text>
                    
                    {productoInfo.foto && (
                        <Image source={{ uri: productoInfo.foto }} style={styles.imagen} />
                    )}

                    {/* API 2: GENERADOR DE QR */}
                    <Text style={[styles.textoResaltado, { marginTop: 20, textAlign: 'center' }]}>QR del Producto (API 2):</Text>
                    <Image 
                        source={{ uri: `https://api.qrserver.com/v1/create-qr-code/?size=150x150&data=${codigo}` }} 
                        style={{ width: 150, height: 150, alignSelf: 'center', marginTop: 10 }} 
                        resizeMode="contain"
                    />
                </View>
            )}

            <View style={{ marginTop: 30, marginBottom: 20 }}>
                <Button title="Cerrar Sesión" onPress={cerrarSesion} color="#d9534f" />
            </View>
        </ScrollView>
    );
}

const styles = StyleSheet.create({
    container: { flexGrow: 1, padding: 20, justifyContent: 'center', backgroundColor: '#f4f4f4' },
    titulo: { fontSize: 28, fontWeight: 'bold', marginBottom: 25, textAlign: 'center', color: '#333', marginTop: 20 },
    label: { fontSize: 16, marginBottom: 5, color: '#555' },
    input: { backgroundColor: '#fff', borderWidth: 1, borderColor: '#ccc', padding: 12, marginBottom: 15, borderRadius: 8, fontSize: 16 },
    botonesContainer: { marginBottom: 12 },
    tarjeta: { marginTop: 12, padding: 20, backgroundColor: '#fff', borderRadius: 10, shadowColor: '#000', shadowOffset: { width: 0, height: 2 }, shadowOpacity: 0.1, shadowRadius: 4, elevation: 3 },
    textoResaltado: { fontSize: 16, fontWeight: 'bold', marginBottom: 8, color: '#333' },
    textoNormal: { fontWeight: 'normal', color: '#666' },
    imagen: { width: 140, height: 140, marginTop: 10, alignSelf: 'center', resizeMode: 'contain', borderRadius: 8 }
});