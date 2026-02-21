declare module 'react-native-vector-icons/Ionicons' {
  import { Component } from 'react';
  import { TextStyle } from 'react-native';
  export default class Ionicons extends Component<{
    name: string;
    size?: number;
    color?: string;
    style?: TextStyle;
  }> {}
}

declare module 'react-native-vector-icons/MaterialCommunityIcons' {
  import { Component } from 'react';
  import { TextStyle } from 'react-native';
  export default class MaterialCommunityIcons extends Component<{
    name: string;
    size?: number;
    color?: string;
    style?: TextStyle;
  }> {}
}
