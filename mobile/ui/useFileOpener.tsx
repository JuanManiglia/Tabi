import { useState } from 'react'
import { Modal, Text, View } from 'react-native'
import * as Sharing from 'expo-sharing'
import { Image } from 'expo-image'
import { useSafeAreaInsets } from 'react-native-safe-area-context'
import { font } from '../theme'
import { Tap } from './index'
import { ensureLocal, isImage } from '../data/docs'
import type { DocFile } from '../data/docs'

// Abrir un archivo del viaje: las imágenes (entradas con QR, billetes en foto)
// en un visor a pantalla completa; el resto, en la app que elija el usuario.
// Devuelve el aviso de fallo y el visor, que la pantalla coloca donde quiera.
export function useFileOpener(tripId: string) {
  const insets = useSafeAreaInsets()
  const [viewer, setViewer] = useState<{ uri: string; name: string } | null>(null)
  const [notice, setNotice] = useState<string | null>(null)

  const open = async (f: DocFile) => {
    setNotice(null)
    const uri = await ensureLocal(tripId, f)
    if (!uri) {
      setNotice('NO SE PUDO ABRIR · SIN CONEXIÓN Y SIN COPIA GUARDADA')
      return
    }
    if (isImage(f)) {
      setViewer({ uri, name: f.name })
      return
    }
    try {
      await Sharing.shareAsync(uri, { mimeType: f.mime ?? 'application/pdf', dialogTitle: f.name })
    } catch {
      setNotice('NO HAY APP PARA ABRIR ESTE ARCHIVO')
    }
  }

  const viewerEl = (
    <Modal visible={viewer != null} animationType="fade" onRequestClose={() => setViewer(null)} statusBarTranslucent>
      <View style={{ flex: 1, backgroundColor: '#000000' }}>
        {viewer ? <Image source={viewer.uri} contentFit="contain" style={{ flex: 1 }} accessibilityLabel={viewer.name} /> : null}
        <Tap
          accessibilityRole="button"
          accessibilityLabel="Cerrar"
          onPress={() => setViewer(null)}
          hitSlop={8}
          style={{ position: 'absolute', top: insets.top + 8, left: 14, width: 40, height: 40, alignItems: 'center', justifyContent: 'center', backgroundColor: 'rgba(15,16,18,0.72)' }}
        >
          <Text style={{ fontFamily: font.mono600, fontSize: 20, lineHeight: 22, color: '#F2F0EA' }}>←</Text>
        </Tap>
      </View>
    </Modal>
  )

  return { open, notice, viewerEl }
}
