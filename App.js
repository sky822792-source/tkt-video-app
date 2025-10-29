import 'react-native-gesture-handler';
import React from 'react';
import { View, Text, StyleSheet } from 'react-native';
import { NavigationContainer } from '@react-navigation/native';
import { createStackNavigator } from '@react-navigation/stack';
import { StatusBar } from 'expo-status-bar';

// 导入屏幕组件
import LoginScreen from './src/screens/LoginScreen';
import RegisterScreen from './src/screens/RegisterScreen';
import HomeScreen from './src/screens/HomeScreen';
import VideoPlayerScreen from './src/screens/VideoPlayerScreen';
import AdminScreen from './src/screens/AdminScreen';

// 简单测试页面，用于排查白屏渲染问题
const TestScreen = () => (
  <View style={styles.testContainer}>
    <StatusBar style="auto" />
    <Text style={styles.testTitle}>应用渲染测试</Text>
    <Text style={styles.testSubtitle}>如果能看到这段文字，说明Web渲染正常。</Text>
  </View>
);

const styles = StyleSheet.create({
  testContainer: {
    flex: 1,
    alignItems: 'center',
    justifyContent: 'center',
    backgroundColor: '#f5f5f5',
  },
  testTitle: {
    fontSize: 24,
    fontWeight: 'bold',
    color: '#333',
    marginBottom: 8,
  },
  testSubtitle: {
    fontSize: 16,
    color: '#666',
  },
});

// 创建导航栈
const Stack = createStackNavigator();

export default function App() {
  return (
    <NavigationContainer>
      <StatusBar style="auto" />
      <Stack.Navigator initialRouteName="Login">
        <Stack.Screen 
          name="Test" 
          component={TestScreen} 
          options={{ title: '渲染测试' }} 
        />
        <Stack.Screen 
          name="Login" 
          component={LoginScreen} 
          options={{ title: '用户登录' }} 
        />
        <Stack.Screen 
          name="Register" 
          component={RegisterScreen} 
          options={{ title: '用户注册' }} 
        />
        <Stack.Screen 
          name="Home" 
          component={HomeScreen} 
          options={{ title: '视频列表', headerLeft: () => null }} 
        />
        <Stack.Screen 
          name="VideoPlayer" 
          component={VideoPlayerScreen} 
          options={{ title: '视频播放' }} 
        />
        <Stack.Screen 
          name="Admin" 
          component={AdminScreen} 
          options={{ title: '管理后台' }} 
        />
      </Stack.Navigator>
    </NavigationContainer>
  );
}