import React, { useState } from 'react';
import { 
  StyleSheet, 
  View, 
  Text, 
  TextInput, 
  TouchableOpacity, 
  Alert,
  ActivityIndicator,
  ScrollView
} from 'react-native';
import { registerUser } from '../services/authService';

const RegisterScreen = ({ navigation }) => {
  const [username, setUsername] = useState('');
  const [password, setPassword] = useState('');
  const [confirmPassword, setConfirmPassword] = useState('');
  const [activationCode, setActivationCode] = useState('');
  const [loading, setLoading] = useState(false);
  const [feedback, setFeedback] = useState('');

  const handleRegister = async () => {
    // 表单验证
    if (!username || !password || !confirmPassword || !activationCode) {
      setFeedback('错误：请填写所有必填字段');
      Alert.alert('错误', '请填写所有必填字段');
      return;
    }

    if (password !== confirmPassword) {
      setFeedback('错误：两次输入的密码不一致');
      Alert.alert('错误', '两次输入的密码不一致');
      return;
    }

    setFeedback('正在注册...');
    setLoading(true);
    try {
      const result = await registerUser(username, password, activationCode);
      setLoading(false);
      
      if (result.success) {
        setFeedback('注册成功：请等待管理员审核激活');
        Alert.alert(
          '注册成功', 
          '您的账号已创建，需要等待管理员审核后才能登录。',
          [{ text: '确定', onPress: () => navigation.navigate('Login') }]
        );
      } else {
        setFeedback('注册失败：' + result.error);
        Alert.alert('注册失败', result.error);
      }
    } catch (error) {
      setLoading(false);
      setFeedback('错误：注册过程中发生错误');
      Alert.alert('错误', '注册过程中发生错误');
      console.error(error);
    }
  };

  return (
    <ScrollView style={styles.container}>
      <View style={styles.content}>
        <Text style={styles.title}>创建新账号</Text>
        <Text style={styles.subtitle}>请填写以下信息完成注册</Text>
        
        <View style={styles.formContainer}>
          <TextInput
            style={styles.input}
            placeholder="用户名"
            value={username}
            onChangeText={setUsername}
            autoCapitalize="none"
          />
          
          <TextInput
            style={styles.input}
            placeholder="激活码"
            value={activationCode}
            onChangeText={setActivationCode}
            autoCapitalize="none"
          />
          
          <TextInput
            style={styles.input}
            placeholder="密码"
            value={password}
            onChangeText={setPassword}
            secureTextEntry
          />
          
          <TextInput
            style={styles.input}
            placeholder="确认密码"
            value={confirmPassword}
            onChangeText={setConfirmPassword}
            secureTextEntry
          />
          
          <TouchableOpacity 
            style={styles.button}
            onPress={handleRegister}
            disabled={loading}
          >
            {loading ? (
              <ActivityIndicator color="#fff" />
            ) : (
              <Text style={styles.buttonText}>注册</Text>
            )}
          </TouchableOpacity>
          
          <TouchableOpacity 
            style={styles.linkContainer}
            onPress={() => navigation.navigate('Login')}
          >
            <Text style={styles.link}>已有账号？返回登录</Text>
          </TouchableOpacity>
        </View>
        {feedback ? (
          <Text style={styles.feedback}>{feedback}</Text>
        ) : null}
        
        <View style={styles.noteContainer}>
          <Text style={styles.noteText}>
            注意：注册后需要等待管理员审核激活账号才能登录系统
          </Text>
          <Text style={styles.contactNote}>
            客服QQ（获取激活码）：3883765226
          </Text>
        </View>
      </View>
    </ScrollView>
  );
};

const styles = StyleSheet.create({
  container: {
    flex: 1,
    backgroundColor: '#f5f5f5',
  },
  content: {
    padding: 20,
    paddingTop: 40,
  },
  title: {
    fontSize: 28,
    fontWeight: 'bold',
    textAlign: 'center',
    marginBottom: 10,
    color: '#333',
  },
  subtitle: {
    fontSize: 18,
    textAlign: 'center',
    marginBottom: 30,
    color: '#666',
  },
  formContainer: {
    backgroundColor: '#fff',
    borderRadius: 10,
    padding: 20,
    shadowColor: '#000',
    shadowOffset: { width: 0, height: 2 },
    shadowOpacity: 0.1,
    shadowRadius: 5,
    elevation: 3,
  },
  input: {
    height: 50,
    borderWidth: 1,
    borderColor: '#ddd',
    borderRadius: 8,
    marginBottom: 15,
    paddingHorizontal: 15,
    fontSize: 16,
    backgroundColor: '#fafafa',
  },
  button: {
    backgroundColor: '#4a90e2',
    height: 50,
    borderRadius: 8,
    justifyContent: 'center',
    alignItems: 'center',
    marginTop: 10,
  },
  buttonText: {
    color: '#fff',
    fontSize: 16,
    fontWeight: 'bold',
  },
  linkContainer: {
    marginTop: 20,
    alignItems: 'center',
  },
  link: {
    color: '#4a90e2',
    fontSize: 16,
  },
  noteContainer: {
    marginTop: 20,
    padding: 15,
    backgroundColor: '#fff9db',
    borderRadius: 8,
    borderLeftWidth: 4,
    borderLeftColor: '#ffd43b',
  },
  noteText: {
    color: '#664d03',
    fontSize: 14,
  },
  contactNote: {
    marginTop: 8,
    color: '#1e90ff',
    fontSize: 14,
    textAlign: 'center',
  },
  feedback: {
    marginTop: 12,
    textAlign: 'center',
    color: '#666',
  },
});

export default RegisterScreen;