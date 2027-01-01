import type { ReactNode } from 'react';
import { Pressable, ScrollView, Text, TextInput, View } from 'react-native';
import {
  ESPACIADO,
  FUENTE_MOVIL,
  PESO,
  RADIO,
  TEXTO_SOBRE_MARCA,
} from '@saldo-disponible/design-tokens';
import { useTema } from './tema';

export function Pantalla({ children }: { children: ReactNode }) {
  const t = useTema();
  return (
    <ScrollView
      style={{ flex: 1, backgroundColor: t.superficie }}
      keyboardShouldPersistTaps="handled"
    >
      <View style={{ padding: ESPACIADO.xl, gap: ESPACIADO.md }}>
        {children}
      </View>
    </ScrollView>
  );
}

export function Titulo({ children }: { children: ReactNode }) {
  const t = useTema();
  return (
    <Text
      style={{
        fontFamily: FUENTE_MOVIL,
        fontSize: 18,
        fontWeight: PESO.semibold,
        color: t.texto,
      }}
    >
      {children}
    </Text>
  );
}

export function Texto({ children, muted = false }: { children: ReactNode; muted?: boolean }) {
  const t = useTema();
  return (
    <Text
      style={{
        fontFamily: FUENTE_MOVIL,
        fontSize: 14,
        fontWeight: PESO.regular,
        color: muted ? t.textoMuted : t.texto,
        lineHeight: 20,
      }}
    >
      {children}
    </Text>
  );
}

export function Aviso({ children }: { children: ReactNode }) {
  const t = useTema();
  return (
    <Text
      style={{
        fontFamily: FUENTE_MOVIL,
        fontSize: 14,
        fontWeight: PESO.regular,
        color: t.alertaTecnica,
        lineHeight: 20,
      }}
    >
      {children}
    </Text>
  );
}

export function Formulario({ children }: { children: ReactNode }) {
  return <View style={{ gap: ESPACIADO.md }}>{children}</View>;
}

export function CampoTexto({
  placeholder,
  value,
  onChangeText,
  secureTextEntry = false,
  keyboardType,
}: {
  placeholder: string;
  value: string;
  onChangeText: (texto: string) => void;
  secureTextEntry?: boolean;
  keyboardType?: 'default' | 'email-address';
}) {
  const t = useTema();
  return (
    <TextInput
      placeholder={placeholder}
      accessibilityLabel={placeholder}
      value={value}
      onChangeText={onChangeText}
      secureTextEntry={secureTextEntry}
      keyboardType={keyboardType}
      autoCapitalize="none"
      autoCorrect={false}
      style={{
        fontFamily: FUENTE_MOVIL,
        borderWidth: 1,
        borderColor: t.borde,
        borderRadius: RADIO.control,
        padding: ESPACIADO.md,
        fontSize: 16,
        color: t.texto,
        backgroundColor: t.superficie,
      }}
    />
  );
}

export function Boton({
  children,
  onPress,
  variante = 'primario',
  deshabilitado = false,
}: {
  children: ReactNode;
  onPress: () => void;
  variante?: 'primario' | 'secundario';
  deshabilitado?: boolean;
}) {
  const t = useTema();
  const primario = {
    backgroundColor: deshabilitado ? t.textoMuted : t.marca,
    borderRadius: RADIO.control,
    padding: ESPACIADO.md,
    alignItems: 'center' as const,
  };
  const secundario = {
    backgroundColor: 'transparent',
    borderWidth: 1,
    borderColor: t.marca,
    borderRadius: RADIO.control,
    padding: ESPACIADO.md,
    alignItems: 'center' as const,
  };
  const estilo = variante === 'primario' ? primario : secundario;
  const colorTexto =
    variante === 'primario'
      ? TEXTO_SOBRE_MARCA
      : deshabilitado
        ? t.textoMuted
        : t.marca;
  return (
    <Pressable
      onPress={onPress}
      disabled={deshabilitado}
      style={({ pressed }) => {
        if (deshabilitado) {
          return estilo;
        }
        if (variante === 'primario') {
          return { ...estilo, backgroundColor: pressed ? t.marcaPresionado : t.marca };
        }
        return { ...estilo, borderColor: pressed ? t.marcaPresionado : t.marca };
      }}
    >
      <Text
        style={{
          fontFamily: FUENTE_MOVIL,
          fontSize: 16,
          fontWeight: PESO.semibold,
          color: colorTexto,
        }}
      >
        {children}
      </Text>
    </Pressable>
  );
}